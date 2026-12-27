package app.satzwerk.wear

import app.satzwerk.wear.model.*
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

val fixtures = File(System.getProperty("satzwerk.fixtures")!!)
val phoneState: PhoneState = WatchJson.decodeFromString(File(fixtures, "state.json").readText())
val workout: Workout = phoneState.workout!!

class LogicTest {
  private fun ref(s: String) = SetRef(s.substringBefore("-"), s)
  private fun Workout.done(vararg keys: String) = copy(exercises = exercises.map { e -> e.copy(sets = e.sets.map { if (it.key in keys) it.copy(done = true) else it }) })

  @Test fun `Zustand vom Handy wird vollstaendig gelesen`() {
    assertEquals("Oberkörper", workout.name)
    assertEquals(4, workout.exercises.size)
    assertEquals(62.5, workout.exercises[0].sets[1].weight!!, 0.0)
    assertEquals(listOf(12.0, 16.0, 24.0), workout.exercises[1].weights.options)
    assertEquals(3L, phoneState.acks["a1b2c3d4"])
    // Unverändert zurück: Das Handy braucht die Intervall-Einstellung wieder.
    val back = WatchJson.decodeFromString<Workout>(WatchJson.encodeToString(Workout.serializer(), workout))
    assertEquals(workout, back)
  }

  @Test fun `Reihenfolge - Uebung zu Ende, dann Supersatz reihum`() {
    var w = workout
    val order = mutableListOf<String>()
    var next = w.firstOpenSet()
    while (next != null) {
      order += next.set
      w = w.done(next.set)
      next = w.nextOpenSet(next)
    }
    assertEquals(listOf("0-0", "0-1", "0-2", "1-0", "2-0", "1-1", "2-1", "3-0"), order)
    assertNull(w.firstOpenSet())
  }

  @Test fun `Einstieg mitten im Supersatz nimmt die Uebung mit weniger Saetzen`() {
    assertEquals("2-0", workout.done("0-0", "0-1", "0-2", "1-0").firstOpenSet()!!.set)
  }

  @Test fun `Ausgelassene Saetze kommen am Ende wieder dran`() {
    assertEquals("0-1", workout.done("0-0", "0-2", "1-0", "1-1", "2-0", "2-1", "3-0").nextOpenSet(ref("3-0"))!!.set)
  }

  @Test fun `Pause im Supersatz erst nach der Runde`() {
    assertEquals(120, workout.restAfter("0"))
    assertEquals(0, workout.restAfter("1"))
    assertEquals(90, workout.restAfter("2"))
  }

  @Test fun `Abhaken fuellt leere Felder vom letzten Mal`() {
    val row = workout.exercises[1]
    assertEquals(Values(weight = 16.0, reps = 10.0, repsRight = 10.0), completed(row, row.sets[0])!!.values)
    val plank = workout.exercises[3]
    assertEquals(60.0, completed(plank, plank.sets[0])!!.values.duration!!, 0.0)
    assertNull(completed(plank, plank.sets[0].copy(prev = null)))
  }

  @Test fun `Neues Gewicht zieht gleiche offene Saetze mit, Aufwaermen bleibt`() {
    val bench = workout.exercises[0]
    assertEquals(listOf("0-1", "0-2"), changed(bench, "0-1", Field.WEIGHT, 65.0).map { it.key })
    assertEquals(listOf("0-1"), changed(bench, "0-1", Field.REPS, 6.0).map { it.key })
    assertEquals(listOf("0-0"), changed(bench, "0-0", Field.WEIGHT, 50.0).map { it.key })
    val withDone = bench.copy(sets = bench.sets.map { if (it.key == "0-2") it.copy(done = true) else it })
    assertEquals(listOf("0-1"), changed(withDone, "0-1", Field.WEIGHT, 65.0).map { it.key })
  }

  @Test fun `Unbestaetigtes liegt ueber dem Stand vom Handy, Bestaetigtes nicht mehr`() {
    val bench = workout.exercises[0]
    fun patch(seq: Long) = PatchOp("a1b2c3d4", seq, 0, workout.id, listOf(completed(bench, bench.sets[0])!!), Rest(5000, 120.0))
    assertFalse(merged(phoneState, listOf(patch(3)))!!.exercises[0].sets[0].done)
    val w = merged(phoneState, listOf(patch(4)))!!
    assertTrue(w.exercises[0].sets[0].done)
    assertEquals(5000L, w.rest!!.endsAt)
    assertNull(merged(phoneState, listOf(patch(4), PatchOp("a1b2c3d4", 5, 0, workout.id, emptyList(), Rest(0, 0.0))))!!.rest)
    assertNull(merged(phoneState, listOf(FinishOp("a1b2c3d4", 4, 0, workout.id))))
    // Ein anderes Workout bleibt unberührt.
    assertEquals(workout, merged(phoneState, listOf(FinishOp("a1b2c3d4", 4, 0, 1))))
  }

  @Test fun `Auswahlwerte`() {
    val bench = workout.exercises[0]
    val w = bench.choices(Field.WEIGHT, 61.0)
    assertEquals(20.0, w.first(), 0.0)
    assertEquals(listOf(60.0, 61.0, 62.5), w.subList(w.indexOf(60.0), w.indexOf(62.5) + 1))
    assertEquals(listOf(12.0, 16.0, 24.0), workout.exercises[1].choices(Field.WEIGHT, 16.0))
    val pull = workout.exercises[2].choices(Field.WEIGHT, null)
    assertEquals(-50.0, pull.first(), 0.0)
    assertTrue(0.0 in pull)
    assertEquals(65.0, workout.exercises[3].choices(Field.DURATION, 65.0).let { it[choiceIndex(it, 65.0)] }, 0.0)
    val stange15 = bench.copy(weights = WeightRule(null, 2.5, 8.0)).choices(Field.WEIGHT, null)
    assertEquals(listOf(8.0, 10.0), stange15.take(2))
  }

  @Test fun `Texte`() {
    assertEquals("62,5 kg × 8", workout.exercises[0].describe(workout.exercises[0].sets[1], "kg"))
    assertEquals("137,79 lbs × 8", workout.exercises[0].describe(workout.exercises[0].sets[1], "lbs"))
    assertEquals("16 kg × 10 × 10", workout.exercises[1].describe(workout.exercises[1].sets[0], "kg"))
    assertEquals("6", workout.exercises[2].describe(workout.exercises[2].sets[0], "kg"))
    assertEquals("1:00", workout.exercises[3].describe(workout.exercises[3].sets[0], "kg"))
    assertEquals("−5", number(-5.0))
    assertEquals("1:02:05", clock(3725.0))
  }
}
