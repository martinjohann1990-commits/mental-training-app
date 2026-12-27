package app.satzwerk.wear.data

import app.satzwerk.wear.app
import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.WearableListenerService

/** Nimmt neue Stände vom Handy an, auch wenn die Uhr-App gerade nicht offen ist (Pausentimer!). */
class PhoneListenerService : WearableListenerService() {
  override fun onDataChanged(events: DataEventBuffer) {
    for (event in events) {
      if (event.type != DataEvent.TYPE_CHANGED) continue
      val json = event.dataItem.data?.toString(Charsets.UTF_8) ?: continue
      when (event.dataItem.uri.path) {
        STATE_PATH -> app.store.onPhoneState(json)
        ROUTINES_PATH -> app.store.onRoutines(json)
      }
    }
  }
}
