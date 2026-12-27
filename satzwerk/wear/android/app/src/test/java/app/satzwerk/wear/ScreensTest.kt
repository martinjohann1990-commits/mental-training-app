package app.satzwerk.wear

import android.graphics.Bitmap
import android.graphics.Canvas
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performRotaryScrollInput
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.test.core.app.ApplicationProvider
import app.satzwerk.wear.data.PhoneLink
import app.satzwerk.wear.data.WatchStore
import app.satzwerk.wear.model.*
import app.satzwerk.wear.ui.Actions
import app.satzwerk.wear.ui.RestScreen
import app.satzwerk.wear.ui.SatzwerkUi
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.ExternalResource
import org.junit.runner.RunWith
import org.robolectric.ParameterizedRobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import java.io.File

/** Bedient die Oberfläche auf beiden Größen der Pixel Watch und legt Bilder unter build/shots ab. */
@OptIn(ExperimentalTestApi::class)
@RunWith(ParameterizedRobolectricTestRunner::class)
@Config(sdk = [36], application = android.app.Application::class)
class ScreensTest(private val size: Int) {
  companion object {
    /** 41 mm: 192 dp, 45 mm: 228 dp. */
    @JvmStatic
    @ParameterizedRobolectricTestRunner.Parameters(name = "{0}dp")
    fun sizes() = listOf(192, 228)
  }

  /** Vor dem Start der Activity, damit sie von Anfang an die richtige Größe hat. */
  @get:Rule(order = 0)
  val screen = object : ExternalResource() {
    override fun before() = RuntimeEnvironment.setQualifiers("w${size}dp-h${size}dp-small-notlong-round-watch-xhdpi")
  }

  @get:Rule(order = 1)
  val rule = createAndroidComposeRule<ComponentActivity>()

  private val store by lazy {
    WatchStore(
      ApplicationProvider.getApplicationContext<android.content.Context>().getSharedPreferences("ui", 0),
      object : PhoneLink {
        override fun send(op: Op) = Unit
        override fun delete(ops: List<Op>) = Unit
      }
    )
  }

  private val actions = object : Actions {
    override fun start(routineId: String) = store.start(workout)
    override fun refresh() = Unit
    override fun complete(ref: SetRef) = store.complete(ref)
    override fun reopen(ref: SetRef) = store.reopen(ref)
    override fun change(ref: SetRef, field: Field, value: Double?) = store.change(ref, field, value)
    override fun addSet(exKey: String) = store.addSet(exKey)
    override fun adjustRest(seconds: Int) = store.adjustRest(seconds)
    override fun skipRest() = store.skipRest()
    override fun saveWorkout() = store.finish()
    override fun discardWorkout() = store.discard()
  }

  private fun show() {
    rule.setContent {
      val ui by store.ui.collectAsState()
      SatzwerkUi(ui, null, actions)
    }
  }

  private fun shot(name: String) {
    rule.waitForIdle()
    val dir = File(System.getProperty("satzwerk.shots")!!).apply { mkdirs() }
    val view = rule.activity.window.decorView
    val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
    rule.runOnUiThread { view.draw(Canvas(bitmap)) }
    File(dir, "$name-$size.png").outputStream().use { bitmap.compress(Bitmap.CompressFormat.PNG, 100, it) }
  }

  private fun scrollTo(text: String) = rule.onNode(hasScrollToNodeAction()).performScrollToNode(hasText(text))
  private fun tap(text: String) = rule.onNodeWithText(text).performClick()
  private fun press(description: String) = rule.onNodeWithContentDescription(description).performClick()

  @Test fun `Ohne Daten vom Handy`() {
    show()
    rule.onNodeWithText("Öffne Satzwerk einmal", substring = true).assertIsDisplayed()
    shot("leer")
  }

  @Test fun `Vom Start bis zum Speichern`() {
    // Der Pausen-Countdown läuft in Echtzeit; die Testuhr soll nicht darauf warten.
    rule.mainClock.autoAdvance = true
    store.onRoutines("""{"v":1,"routines":[{"id":"a","name":"Oberkörper","exercises":4,"sets":8},{"id":"b","name":"Kettlebell Ganzkörper","exercises":1,"sets":1}]}""")
    show()
    shot("start")
    tap("Oberkörper")
    rule.onNodeWithText("Aufwärmen 1/1").assertIsDisplayed()
    rule.onNodeWithText("Bankdrücken").assertIsDisplayed()
    shot("satz")

    press("kg ändern")
    shot("einstellen")
    press("Übernehmen")
    rule.onNodeWithText("Bankdrücken").assertIsDisplayed()

    press("Satz abhaken")
    rule.onNodeWithContentDescription("Pause überspringen").assertIsDisplayed()
    rule.onNodeWithText("62,5 kg × 8").assertIsDisplayed()
    shot("pause")
    tap("62,5 kg × 8")
    rule.onNodeWithText("Satz 1/2").assertDoesNotExist()
    shot("satz-in-pause")
    rule.onNodeWithText("Pause", substring = true).performClick()
    press("Pause überspringen")
    rule.onNodeWithText("Satz 1/2").assertIsDisplayed()

    tap("Bankdrücken")
    shot("uebersicht")
    scrollTo("Kettlebell-Rudern")
    tap("Kettlebell-Rudern")
    shot("uebung")
    scrollTo("16 kg × 10 × 10")
    tap("16 kg × 10 × 10")
    rule.onNodeWithText("Kettlebell-Rudern").assertIsDisplayed()
    shot("satz-seiten")
    press("Satz abhaken")
    // Supersatz: ohne Pause weiter mit der nächsten Übung.
    rule.onNodeWithText("Klimmzug").assertIsDisplayed()
    assertNull(store.ui.value.workout!!.rest)
    shot("supersatz")

    tap("Klimmzug")
    scrollTo("Workout beenden")
    tap("Workout beenden")
    shot("beenden")
    scrollTo("Speichern")
    tap("Speichern")
    rule.waitForIdle()
    assertNull(store.ui.value.workout)
    shot("danach")
  }

  @Test fun `Alle Saetze erledigt`() {
    store.start(workout.copy(exercises = listOf(workout.exercises[0].copy(rest = 0, sets = workout.exercises[0].sets.take(1)))))
    show()
    press("Satz abhaken")
    rule.onNodeWithText("Alles geschafft!").assertIsDisplayed()
    shot("fertig")
    tap("Beenden")
    rule.onNodeWithText("Beenden?").assertIsDisplayed()
    assertEquals(1, store.ui.value.workout!!.summary().done)
  }

  @Test fun `Fehlende Zeit fuehrt zum Einstellrad`() {
    val plank = workout.exercises[3]
    store.start(workout.copy(exercises = listOf(plank.copy(sets = plank.sets.map { it.copy(prev = null) }))))
    show()
    shot("intervall")
    press("Satz abhaken")
    rule.onNodeWithText("Zeit").assertIsDisplayed()
    shot("zeit")
    assertTrue(store.ui.value.workout!!.summary().done == 0)
  }

  @Test fun `Krone verstellt den Wert`() {
    store.start(workout)
    show()
    press("kg ändern")
    rule.onNodeWithContentDescription("kg 40", substring = true).assertIsDisplayed()
    rule.onNodeWithContentDescription("kg 40", substring = true).performRotaryScrollInput { rotateToScrollVertically(400f) }
    rule.waitForIdle()
    press("Übernehmen")
    val weight = store.ui.value.workout!!.exercises[0].sets[0].weight!!
    assertTrue("Gewicht $weight", weight > 40.0)
  }

  @Test fun `Pausenring laeuft mit`() {
    val rest = Rest(endsAt = 100_000, total = 100.0)
    var now by mutableLongStateOf(0L)
    rule.setContent { RestScreen(rest, now, null, "kg", {}, {}, {}) }
    // Links am Rand: bei voller Pause orange, nach drei Vierteln leer.
    fun edge(): Int {
      rule.waitForIdle()
      rule.mainClock.advanceTimeBy(2_000)
      val view = rule.activity.window.decorView
      val bitmap = Bitmap.createBitmap(view.width, view.height, Bitmap.Config.ARGB_8888)
      rule.runOnUiThread { view.draw(Canvas(bitmap)) }
      return android.graphics.Color.red(bitmap.getPixel(12, view.height / 2))
    }
    assertTrue(edge() > 200)
    now = 75_000
    assertTrue(edge() < 100)
  }

  @Test fun `Langer Name und grosse Werte`() {
    val bench = workout.exercises[0]
    val sets = bench.sets.map { it.copy(type = "normal", weight = 122.47, reps = 12.0, prev = null) }
    store.start(workout.copy(exercises = listOf(bench.copy(name = "Bulgarische Kniebeuge mit zwei Kurzhanteln", rest = 180, sets = sets))))
    show()
    rule.onNodeWithContentDescription("Wdh. ändern").assertIsDisplayed()
    shot("lang")
    press("Satz abhaken")
    shot("lang-pause")
  }
}
