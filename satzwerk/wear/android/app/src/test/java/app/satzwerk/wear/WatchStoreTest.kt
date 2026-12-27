package app.satzwerk.wear

import android.content.Context
import android.content.SharedPreferences
import androidx.test.core.app.ApplicationProvider
import app.satzwerk.wear.data.PhoneLink
import app.satzwerk.wear.data.WatchStore
import app.satzwerk.wear.model.*
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = android.app.Application::class)
class WatchStoreTest {
  private val sent = mutableListOf<Op>()
  private val deleted = mutableListOf<Op>()
  private val link = object : PhoneLink {
    override fun send(op: Op) { sent += op }
    override fun delete(ops: List<Op>) { deleted += ops }
  }
  private var time = 1767200000000L
  private val prefs: SharedPreferences = ApplicationProvider.getApplicationContext<Context>().getSharedPreferences("t", 0)
  private fun open() = WatchStore(prefs, link, { time })
  private fun state(acks: Map<String, Long>, w: Workout?) = WatchJson.encodeToString(PhoneState.serializer(), PhoneState(1, "kg", acks, w))
  private val template = workout.copy(id = 0)

  @Before fun setUp() {
    prefs.edit().clear().putString("src", "a1b2c3d4").commit()
  }

  @Test fun `Ganzes Workout ohne Handy, uebersteht Neustart, danach Quittung`() {
    var store = open()
    assertNull(store.ui.value.routines)
    store.start(template)
    val id = time
    assertTrue(store.complete(SetRef("0", "0-0")))
    assertEquals(time + 120_000, store.ui.value.workout!!.rest!!.endsAt)
    store.change(SetRef("0", "0-1"), Field.WEIGHT, 65.0)
    assertTrue(store.complete(SetRef("1", "1-0")))
    store.addSet("1")

    store = open()
    val w = store.ui.value.workout!!
    assertEquals(id, w.id)
    assertEquals(3, w.exercises[1].sets.size)
    assertEquals(2, w.summary().done)
    assertEquals(5, store.ui.value.pending)
    store.finish()
    assertNull(store.ui.value.workout)

    // Diese Datei liest der Test der Handy-App (src/domain/__tests__/watch.test.ts).
    val json = Json { prettyPrint = true; prettyPrintIndent = "  " }
    val text = json.encodeToString(JsonElement.serializer(), WatchJson.encodeToJsonElement(ListSerializer(Op.serializer()), sent.toList())) + "\n"
    val file = File(fixtures, "ops.json")
    if (System.getenv("UPDATE_FIXTURES") != null || !file.exists()) file.writeText(text)
    assertEquals(Json.parseToJsonElement(file.readText()), Json.parseToJsonElement(text))

    // Handy hat erst die Hälfte verarbeitet: Beendet bleibt beendet.
    store.onPhoneState(state(mapOf("a1b2c3d4" to 3), merged(PhoneState(), sent.take(3))))
    assertNull(store.ui.value.workout)
    assertEquals(3, store.ui.value.pending)
    store.onPhoneState(state(mapOf("a1b2c3d4" to 6), null))
    assertEquals(0, store.ui.value.pending)
    assertEquals(6, deleted.size)
  }

  @Test fun `Verspaeteter alter Stand nimmt nichts zurueck`() {
    val store = open()
    store.onPhoneState(state(mapOf("a1b2c3d4" to 0), workout))
    store.complete(SetRef("0", "0-0"))
    val after = store.ui.value.workout
    store.onPhoneState(state(mapOf("a1b2c3d4" to 1), after))
    store.onPhoneState(state(mapOf("a1b2c3d4" to 0), workout))
    assertTrue(store.ui.value.workout!!.exercises[0].sets[0].done)
  }

  @Test fun `Neu installiertes Handy ohne Quittungen gilt trotzdem`() {
    val store = open()
    store.onPhoneState(state(mapOf("a1b2c3d4" to 9), workout))
    store.onPhoneState(state(emptyMap(), null))
    assertNull(store.ui.value.workout)
  }

  @Test fun `Pause aendern und ueberspringen`() {
    val store = open()
    store.start(template)
    store.complete(SetRef("0", "0-0"))
    store.adjustRest(15)
    assertEquals(time + 135_000, store.ui.value.workout!!.rest!!.endsAt)
    time += 130_000
    store.adjustRest(-15)
    assertNull(store.ui.value.workout!!.rest)
    store.complete(SetRef("0", "0-1"))
    assertNotNull(store.ui.value.workout!!.rest)
    store.skipRest()
    assertNull(store.ui.value.workout!!.rest)
  }

  @Test fun `Satz ohne Werte wird nicht abgehakt, erledigter laesst sich oeffnen`() {
    val store = open()
    store.start(template.copy(exercises = template.exercises.map { e -> e.copy(sets = e.sets.map { it.copy(reps = null, repsRight = null, prev = null) }) }))
    assertFalse(store.complete(SetRef("0", "0-1")))
    store.change(SetRef("0", "0-1"), Field.REPS, 5.0)
    assertTrue(store.complete(SetRef("0", "0-1")))
    store.reopen(SetRef("0", "0-1"))
    assertEquals(0, store.ui.value.workout!!.summary().done)
  }

  @Test fun `Kaputte Nachrichten aendern nichts`() {
    val store = open()
    store.onPhoneState(state(emptyMap(), workout))
    store.onPhoneState("{kaputt")
    store.onRoutines("[]")
    assertEquals(workout, store.ui.value.workout)
    assertNull(store.ui.value.routines)
  }
}
