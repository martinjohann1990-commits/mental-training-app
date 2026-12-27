package app.satzwerk.wear

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationManager
import android.content.Intent
import android.os.Vibrator
import androidx.test.core.app.ActivityScenario
import androidx.test.core.app.ApplicationProvider
import app.satzwerk.wear.model.*
import app.satzwerk.wear.rest.RestReceiver
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager

/** Pausenende mit der echten App-Klasse: Wecker, Vibration, Benachrichtigung. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [30, 33, 36])
class RestAlarmTest {
  private val app = ApplicationProvider.getApplicationContext<WearApp>()
  private val alarms = shadowOf(app.getSystemService(AlarmManager::class.java))
  private val vibrator = shadowOf(app.getSystemService(Vibrator::class.java))
  private val notifications = shadowOf(app.getSystemService(NotificationManager::class.java))
  private val titles get() = notifications.allNotifications.map { it.extras.getString("android.title") }

  private fun ring(endsAt: Long) = RestReceiver().onReceive(app, Intent().putExtra("endsAt", endsAt))
  private fun phone(rest: Rest?, w: Workout? = workout.copy(rest = rest)) =
    app.store.onPhoneState(WatchJson.encodeToString(PhoneState.serializer(), PhoneState(workout = w)))

  @Before fun setUp() {
    ShadowAlarmManager.setCanScheduleExactAlarms(true)
    shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
  }

  @Test fun `Pause vom Handy stellt den Wecker, Ende vibriert und meldet den naechsten Satz`() {
    val endsAt = System.currentTimeMillis() + 90_000
    phone(Rest(endsAt, 90.0))
    assertEquals(endsAt, alarms.peekNextScheduledAlarm()!!.triggerAtMs)
    assertNotNull(alarms.peekNextScheduledAlarm()!!.alarmClockInfo)
    assertEquals(listOf("Oberkörper"), titles)
    ring(endsAt)
    assertTrue(vibrator.isVibrating)
    assertTrue("Pause vorbei" in titles)
  }

  @Test fun `Uebersprungen oder verlaengert - alter Wecker bleibt stumm`() {
    val endsAt = System.currentTimeMillis() + 60_000
    phone(Rest(endsAt, 60.0))
    phone(Rest(endsAt + 15_000, 75.0))
    assertEquals(1, alarms.scheduledAlarms.size)
    ring(endsAt)
    assertFalse(vibrator.isVibrating)
    phone(null)
    assertNull(alarms.peekNextScheduledAlarm())
    ring(endsAt + 15_000)
    assertFalse(vibrator.isVibrating)
  }

  @Test fun `Wecker wird bevorzugt zugestellt und bleibt nach Ablauf bestehen`() {
    val endsAt = System.currentTimeMillis() + 300
    phone(Rest(endsAt, 60.0))
    val intent = shadowOf(alarms.peekNextScheduledAlarm()!!.operation).savedIntent
    assertTrue(intent.flags and Intent.FLAG_RECEIVER_FOREGROUND != 0)
    // Kommt der Weckruf verspätet, darf ein neuer Stand vom Handy ihn nicht vorher abräumen.
    Thread.sleep(350)
    phone(Rest(endsAt, 60.0))
    assertNotNull(alarms.peekNextScheduledAlarm())
    ring(endsAt)
    assertTrue(vibrator.isVibrating)
  }

  @Test fun `App offen - nur Vibration`() {
    val endsAt = System.currentTimeMillis() + 60_000
    phone(Rest(endsAt, 60.0))
    app.rest.visible = true
    ring(endsAt)
    assertTrue(vibrator.isVibrating)
    assertFalse("Pause vorbei" in titles)
  }

  @Test fun `Workout zu Ende raeumt auf`() {
    phone(Rest(System.currentTimeMillis() + 60_000, 60.0))
    phone(null, null)
    assertNull(alarms.peekNextScheduledAlarm())
    assertTrue(titles.isEmpty())
  }

  @Test fun `App startet und Schliessen beendet das Workout nicht`() {
    phone(null)
    ActivityScenario.launch(MainActivity::class.java).use { s ->
      s.onActivity { assertTrue(app.rest.visible); it.finish() }
    }
    assertNotNull(app.store.ui.value.workout)
    assertFalse(app.rest.visible)
  }
}
