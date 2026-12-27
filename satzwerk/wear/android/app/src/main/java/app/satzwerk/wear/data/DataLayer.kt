package app.satzwerk.wear.data

import android.content.Context
import android.net.Uri
import android.util.Log
import app.satzwerk.wear.model.Op
import app.satzwerk.wear.model.WatchJson
import app.satzwerk.wear.model.Workout
import com.google.android.gms.wearable.DataClient
import com.google.android.gms.wearable.PutDataRequest
import com.google.android.gms.wearable.Wearable
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await

const val STATE_PATH = "/satzwerk/state"
const val ROUTINES_PATH = "/satzwerk/routines"
private const val ROUTINE_PREFIX = "/satzwerk/routine/"
private const val TAG = "Satzwerk"

/** DataItems bleiben liegen, bis Uhr und Handy wieder verbunden sind. */
class DataLayer(context: Context, private val scope: CoroutineScope) : PhoneLink {
  private val client = Wearable.getDataClient(context)

  private fun path(op: Op) = "/satzwerk/op/${op.src}/${op.seq}"
  private fun uri(path: String): Uri = Uri.Builder().scheme(PutDataRequest.WEAR_URI_SCHEME).path(path).build()

  private fun quietly(what: String, block: suspend () -> Unit) {
    scope.launch {
      runCatching { block() }.onFailure { Log.w(TAG, "$what fehlgeschlagen", it) }
    }
  }

  override fun send(op: Op) = quietly("Senden") {
    val json = WatchJson.encodeToString(Op.serializer(), op)
    client.putDataItem(PutDataRequest.create(path(op)).setData(json.toByteArray()).setUrgent()).await()
  }

  override fun delete(ops: List<Op>) = ops.forEach { op -> quietly("Aufräumen") { client.deleteDataItems(uri(path(op))).await() } }

  private suspend fun read(path: String): String? {
    val items = client.getDataItems(uri(path)).await()
    try {
      return items.firstOrNull()?.data?.toString(Charsets.UTF_8)
    } finally {
      items.release()
    }
  }

  /** Falls eine Meldung verpasst wurde: aktuellen Stand direkt lesen. */
  fun refresh(store: WatchStore) = quietly("Abgleich") {
    read(ROUTINES_PATH)?.let(store::onRoutines)
    read(STATE_PATH)?.let(store::onPhoneState)
    store.resend()
  }

  suspend fun template(routineId: String): Workout? = runCatching {
    read(ROUTINE_PREFIX + routineId)?.let { WatchJson.decodeFromString(Workout.serializer(), it) }
  }.onFailure { Log.w(TAG, "Routine nicht lesbar", it) }.getOrNull()
}
