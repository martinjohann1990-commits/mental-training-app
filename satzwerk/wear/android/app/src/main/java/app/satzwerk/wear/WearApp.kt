package app.satzwerk.wear

import android.app.Application
import android.content.Context
import android.util.Log
import androidx.wear.phone.interactions.notifications.BridgingConfig
import androidx.wear.phone.interactions.notifications.BridgingManager
import app.satzwerk.wear.data.DataLayer
import app.satzwerk.wear.data.WatchStore
import app.satzwerk.wear.rest.RestAlarm
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob

class WearApp : Application() {
  private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)
  val phone by lazy { DataLayer(this, scope) }
  val rest by lazy { RestAlarm(this) }
  val store by lazy { WatchStore(WatchStore.prefs(this), phone, onChange = { rest.sync(it.workout) }) }

  override fun onCreate() {
    super.onCreate()
    // Das Pausenende meldet die Uhr selbst; die Benachrichtigung vom Handy käme sonst doppelt an.
    // Die Tags vergibt src/lib/rest-alerts.ts. Alle anderen (z. B. Gewohnheiten) kommen weiter durch.
    runCatching {
      val config = BridgingConfig.Builder(this, true).addExcludedTags((0..3).map { "satzwerk-rest-$it" }).build()
      BridgingManager.fromContext(this).setConfig(config)
    }.onFailure { Log.w("Satzwerk", "Benachrichtigungen nicht einstellbar", it) }
  }
}

val Context.app: WearApp get() = applicationContext as WearApp
