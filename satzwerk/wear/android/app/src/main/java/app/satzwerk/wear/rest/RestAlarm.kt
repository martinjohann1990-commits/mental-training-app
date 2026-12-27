package app.satzwerk.wear.rest

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.SystemClock
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.Vibrator
import android.media.AudioAttributes
import androidx.core.app.NotificationCompat
import androidx.wear.ongoing.OngoingActivity
import androidx.wear.ongoing.Status
import app.satzwerk.wear.MainActivity
import app.satzwerk.wear.R
import app.satzwerk.wear.app
import app.satzwerk.wear.model.Workout
import app.satzwerk.wear.model.describe
import app.satzwerk.wear.model.find
import app.satzwerk.wear.model.firstOpenSet
import kotlin.math.abs

private const val CHANNEL_REST = "rest"
private const val CHANNEL_WORKOUT = "workout"
private const val ID_REST = 1
private const val ID_WORKOUT = 2
private const val EXTRA_ENDS_AT = "endsAt"

/** Pausenende am Handgelenk und Anzeige des laufenden Workouts auf dem Zifferblatt. */
class RestAlarm(private val context: Context) {
  private val alarms = context.getSystemService(AlarmManager::class.java)
  private val notifications = context.getSystemService(NotificationManager::class.java)

  /** Ist die App gerade sichtbar? Dann genügt die Vibration. */
  @Volatile
  var visible = false

  private var scheduled = 0L
  private var ongoing: List<Any?>? = null

  init {
    notifications.createNotificationChannel(
      NotificationChannel(CHANNEL_REST, "Pausenende", NotificationManager.IMPORTANCE_HIGH).apply {
        // Vibriert wird selbst (auch ohne Erlaubnis für Benachrichtigungen).
        enableVibration(false)
        setSound(null, null)
      }
    )
    notifications.createNotificationChannel(NotificationChannel(CHANNEL_WORKOUT, "Laufendes Workout", NotificationManager.IMPORTANCE_LOW))
  }

  private fun intent(endsAt: Long): PendingIntent = PendingIntent.getBroadcast(
    context,
    0,
    // Ohne diese Kennzeichnung wartet der Weckruf hinter allen Hintergrundmeldungen, kurz nach dem Einschalten minutenlang.
    Intent(context, RestReceiver::class.java).putExtra(EXTRA_ENDS_AT, endsAt).addFlags(Intent.FLAG_RECEIVER_FOREGROUND),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  private fun open(): PendingIntent = PendingIntent.getActivity(
    context,
    0,
    Intent(context, MainActivity::class.java),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  @Synchronized
  fun sync(workout: Workout?) {
    val endsAt = workout?.rest?.endsAt ?: 0
    val running = endsAt > System.currentTimeMillis()
    if (endsAt != scheduled) {
      if (running) {
        schedule(endsAt)
        notifications.cancel(ID_REST)
      } else if (scheduled != 0L || endsAt == 0L) {
        // Ein Wecker im letzten Moment könnte schon unterwegs sein – der Empfänger prüft die Zeit noch einmal.
        alarms.cancel(intent(0))
      }
      scheduled = endsAt
    }
    showWorkout(workout, if (running) endsAt else 0)
  }

  private fun schedule(endsAt: Long) {
    val exact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()
    // Wie ein Wecker, damit auch eine schlafende Uhr pünktlich ist.
    if (exact) alarms.setAlarmClock(AlarmManager.AlarmClockInfo(endsAt, open()), intent(endsAt))
    else alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endsAt, intent(endsAt))
  }

  fun canNotify(): Boolean = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
    context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

  private fun showWorkout(workout: Workout?, restEndsAt: Long) {
    if (workout == null) {
      if (ongoing != null || notifications.activeNotifications.isNotEmpty()) notifications.cancelAll()
      ongoing = null
      return
    }
    val key = listOf(workout.id, workout.name, restEndsAt)
    if (key == ongoing || !canNotify()) return
    ongoing = key
    val elapsedOffset = SystemClock.elapsedRealtime() - System.currentTimeMillis()
    val status = Status.Builder()
    if (restEndsAt > 0) status.addTemplate("Pause #t#").addPart("t", Status.TimerPart(restEndsAt + elapsedOffset))
    else status.addTemplate("Workout #t#").addPart("t", Status.StopwatchPart(workout.id + elapsedOffset))
    val builder = NotificationCompat.Builder(context, CHANNEL_WORKOUT)
      .setSmallIcon(R.drawable.ic_weight)
      .setContentTitle(workout.name)
      .setContentText("Workout läuft")
      .setCategory(NotificationCompat.CATEGORY_WORKOUT)
      .setContentIntent(open())
      .setOngoing(true)
    OngoingActivity.Builder(context, ID_WORKOUT, builder)
      .setStaticIcon(R.drawable.ic_weight)
      .setTouchIntent(open())
      .setStatus(status.build())
      .build()
      .apply(context)
    notifications.notify(ID_WORKOUT, builder.build())
  }

  fun onAlarm(endsAt: Long) {
    val ui = context.app.store.ui.value
    val rest = ui.workout?.rest ?: return
    // Pause wurde inzwischen beendet oder verlängert.
    if (abs(rest.endsAt - endsAt) > 500) return
    vibrate()
    if (!visible && canNotify()) {
      val next = ui.workout.firstOpenSet()?.let(ui.workout::find)
      val builder = NotificationCompat.Builder(context, CHANNEL_REST)
        .setSmallIcon(R.drawable.ic_weight)
        .setContentTitle("Pause vorbei")
        .setContentText(next?.let { (ex, set) -> "${ex.name}: ${ex.describe(set, ui.unit)}" } ?: "Weiter geht’s")
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .setContentIntent(open())
        .setAutoCancel(true)
        .setLocalOnly(true)
        .setTimeoutAfter(60_000)
      notifications.notify(ID_REST, builder.build())
    }
    sync(ui.workout)
  }

  private fun vibrate() {
    val effect = VibrationEffect.createWaveform(longArrayOf(0, 350, 150, 350, 150, 500), -1)
    val vibrator = context.getSystemService(Vibrator::class.java)
    // Als Alarm gekennzeichnet: Vibrationen aus dem Hintergrund unterdrückt Android sonst.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
      vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
    } else {
      @Suppress("DEPRECATION")
      vibrator.vibrate(effect, AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build())
    }
  }
}

class RestReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) = context.app.rest.onAlarm(intent.getLongExtra(EXTRA_ENDS_AT, 0))
}
