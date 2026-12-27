package app.satzwerk.wear

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.lifecycleScope
import app.satzwerk.wear.model.Field
import app.satzwerk.wear.model.SetRef
import app.satzwerk.wear.ui.Actions
import app.satzwerk.wear.ui.SatzwerkUi
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
  private val store get() = app.store
  private var notice by mutableStateOf<String?>(null)
  private var starting = false

  private val askNotifications = registerForActivityResult(ActivityResultContracts.RequestPermission()) { app.rest.sync(store.ui.value.workout) }

  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    setContent {
      val ui by store.ui.collectAsState()
      SatzwerkUi(ui, notice, actions)
    }
  }

  override fun onStart() {
    super.onStart()
    app.rest.visible = true
    app.phone.refresh(store)
  }

  override fun onStop() {
    app.rest.visible = false
    super.onStop()
  }

  private val actions = object : Actions {
    override fun start(routineId: String) = startRoutine(routineId)
    override fun refresh() = app.phone.refresh(store)
    override fun complete(ref: SetRef) = store.complete(ref)
    override fun reopen(ref: SetRef) = store.reopen(ref)
    override fun change(ref: SetRef, field: Field, value: Double?) = store.change(ref, field, value)
    override fun addSet(exKey: String) = store.addSet(exKey)
    override fun adjustRest(seconds: Int) = store.adjustRest(seconds)
    override fun skipRest() = store.skipRest()
    override fun saveWorkout() {
      store.finish()
      notice = "Workout gespeichert. Gefühl und Notiz kannst du am Handy ergänzen."
    }
    override fun discardWorkout() {
      store.discard()
      notice = null
    }
  }

  private fun startRoutine(routineId: String) {
    if (starting) return
    starting = true
    lifecycleScope.launch {
      val template = app.phone.template(routineId)
      starting = false
      if (template == null) {
        notice = "Diese Routine ist noch nicht übertragen. Öffne Satzwerk auf dem Handy und versuche es noch einmal."
        return@launch
      }
      notice = null
      store.start(template)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !app.rest.canNotify()) askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS)
    }
  }
}
