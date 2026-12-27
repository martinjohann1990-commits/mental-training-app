package app.satzwerk.watch

import com.google.android.gms.wearable.DataEvent
import com.google.android.gms.wearable.DataEventBuffer
import com.google.android.gms.wearable.WearableListenerService

/**
 * Google Play-Dienste starten diesen Dienst, sobald die Uhr etwas geändert hat – auch wenn Satzwerk im Hintergrund ist.
 * Läuft die App nicht, bleibt die Änderung als DataItem liegen und wird beim nächsten Öffnen verarbeitet.
 */
class WatchListenerService : WearableListenerService() {
  override fun onDataChanged(events: DataEventBuffer) {
    if (events.none { it.type == DataEvent.TYPE_CHANGED }) return
    // Solange dieser Aufruf dauert, friert Android den Prozess nicht ein.
    WatchModule.notifyOps(MAX_WAIT_MS)
  }

  private companion object {
    const val MAX_WAIT_MS = 4000L
  }
}
