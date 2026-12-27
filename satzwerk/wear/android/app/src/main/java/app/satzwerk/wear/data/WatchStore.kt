package app.satzwerk.wear.data

import android.content.Context
import android.content.SharedPreferences
import androidx.core.content.edit
import app.satzwerk.wear.model.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.serialization.builtins.ListSerializer
import java.util.UUID

data class WatchUi(
  val unit: String = "kg",
  val workout: Workout? = null,
  /** null = noch nie etwas vom Handy bekommen. */
  val routines: List<RoutineInfo>? = null,
  val pending: Int = 0,
  /** Zeitpunkt der ältesten unbestätigten Änderung. */
  val pendingSince: Long? = null
)

/** Überträgt Änderungen zum Handy. Eigene Schnittstelle, damit sich der Speicher ohne Google-Dienste testen lässt. */
interface PhoneLink {
  fun send(op: Op)
  fun delete(ops: List<Op>)
}

/**
 * Stand der Uhr: letzter Stand vom Handy plus eigene, noch nicht bestätigte Änderungen.
 * Beides liegt in den SharedPreferences, die Uhr kommt also auch nach einem Neustart ohne Handy zurecht.
 */
class WatchStore(
  private val prefs: SharedPreferences,
  private val link: PhoneLink,
  private val now: () -> Long = System::currentTimeMillis,
  private val onChange: (WatchUi) -> Unit = {}
) {
  private val opList = ListSerializer(Op.serializer())
  private val src: String = prefs.getString("src", null) ?: UUID.randomUUID().toString().take(8).also { id -> prefs.edit { putString("src", id) } }
  private var seq = prefs.getLong("seq", 0)
  private var phone = read("state", PhoneState.serializer()) ?: PhoneState()
  private var pending: List<Op> = read("pending", opList).orEmpty()
  private var routines: List<RoutineInfo>? = read("routines", RoutineList.serializer())?.routines

  private val flow = MutableStateFlow(snapshot())
  val ui: StateFlow<WatchUi> = flow.asStateFlow()

  private fun <T> read(key: String, serializer: kotlinx.serialization.KSerializer<T>): T? =
    prefs.getString(key, null)?.let { runCatching { WatchJson.decodeFromString(serializer, it) }.getOrNull() }

  private fun snapshot() = WatchUi(phone.unit, merged(phone, pending), routines, pending.size, pending.minOfOrNull { it.at })

  private fun publish() {
    flow.value = snapshot()
    onChange(flow.value)
  }

  @Synchronized
  fun onPhoneState(json: String) {
    val next = runCatching { WatchJson.decodeFromString(PhoneState.serializer(), json) }.getOrNull() ?: return
    // Verspätet eingetroffene ältere Stände würden bestätigte Sätze wieder zurücknehmen.
    if ((next.acks[src] ?: 0) < (phone.acks[src] ?: 0) && next.acks.isNotEmpty()) return
    phone = next
    val acked = next.acks[src] ?: 0
    val (gone, open) = pending.partition { it.seq <= acked }
    pending = open
    prefs.edit {
      putString("state", json)
      putString("pending", WatchJson.encodeToString(opList, pending))
    }
    if (gone.isNotEmpty()) link.delete(gone)
    publish()
  }

  @Synchronized
  fun onRoutines(json: String) {
    val list = runCatching { WatchJson.decodeFromString(RoutineList.serializer(), json) }.getOrNull() ?: return
    routines = list.routines
    prefs.edit { putString("routines", json) }
    publish()
  }

  /** Legt eine Änderung an: erst sichern, dann senden. */
  @Synchronized
  private fun dispatch(wid: Long, make: (src: String, seq: Long, at: Long) -> Op) {
    seq += 1
    val op = make(src, seq, now())
    check(op.wid == wid)
    pending = pending + op
    prefs.edit(commit = true) {
      putLong("seq", seq)
      putString("pending", WatchJson.encodeToString(opList, pending))
    }
    link.send(op)
    publish()
  }

  /** Unbestätigtes erneut senden. Gleiche Inhalte überträgt die Data Layer API nicht doppelt. */
  @Synchronized
  fun resend() = pending.forEach(link::send)

  fun start(template: Workout) {
    val id = now()
    dispatch(id) { s, n, at -> StartOp(s, n, at, id, template.copy(id = id, rest = null)) }
  }

  /** Hakt einen Satz ab und startet die Pause. false = es fehlen Wiederholungen bzw. Zeit. */
  fun complete(ref: SetRef): Boolean {
    val w = ui.value.workout ?: return true
    val (ex, set) = w.find(ref) ?: return true
    val patch = completed(ex, set) ?: return false
    val seconds = w.restAfter(ex.key)
    val rest = if (seconds > 0) Rest(now() + seconds * 1000L, seconds.toDouble()) else null
    dispatch(w.id) { s, n, at -> PatchOp(s, n, at, w.id, listOf(patch), rest) }
    return true
  }

  fun reopen(ref: SetRef) {
    val w = ui.value.workout ?: return
    val (ex, set) = w.find(ref) ?: return
    dispatch(w.id) { s, n, at -> PatchOp(s, n, at, w.id, listOf(SetPatch(ex.key, set.key, set.values, false))) }
  }

  fun change(ref: SetRef, field: Field, value: Double?) {
    val w = ui.value.workout ?: return
    val (ex, set) = w.find(ref) ?: return
    if (set.values.get(field) == value) return
    dispatch(w.id) { s, n, at -> PatchOp(s, n, at, w.id, changed(ex, set.key, field, value)) }
  }

  fun addSet(exKey: String) {
    val w = ui.value.workout ?: return
    val last = w.exercise(exKey)?.sets?.lastOrNull()
    val type = last?.type?.takeIf { it != "warmup" } ?: "normal"
    dispatch(w.id) { s, n, at -> AddOp(s, n, at, w.id, exKey, (last ?: WorkoutSet("")).copy(key = "w$s-$n", type = type, done = false)) }
  }

  fun adjustRest(deltaSeconds: Int) {
    val w = ui.value.workout ?: return
    val rest = w.rest ?: return
    val endsAt = rest.endsAt + deltaSeconds * 1000L
    val next = if (endsAt <= now()) Rest(0, 0.0) else Rest(endsAt, maxOf(rest.total, (endsAt - now()) / 1000.0))
    dispatch(w.id) { s, n, at -> PatchOp(s, n, at, w.id, emptyList(), next) }
  }

  fun skipRest() {
    val w = ui.value.workout ?: return
    dispatch(w.id) { s, n, at -> PatchOp(s, n, at, w.id, emptyList(), Rest(0, 0.0)) }
  }

  fun finish() {
    val w = ui.value.workout ?: return
    dispatch(w.id) { s, n, at -> FinishOp(s, n, at, w.id) }
  }

  fun discard() {
    val w = ui.value.workout ?: return
    dispatch(w.id) { s, n, at -> DiscardOp(s, n, at, w.id) }
  }

  companion object {
    fun prefs(context: Context): SharedPreferences = context.getSharedPreferences("satzwerk", Context.MODE_PRIVATE)
  }
}
