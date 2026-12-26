# Posenerkennung (Android)

Lokales Expo-Modul für den Technik-Check: liest ein Video Bild für Bild und liefert je Bild 33 Körperpunkte.
Alles läuft auf dem Gerät, es wird nichts hochgeladen.

- `analyzeAsync(uri, intervalMs, maxDurationMs)` → Zeitpunkte, Punkte (x, y, Sichtbarkeit), Bildmaße
- `saveFramesAsync(uri, timesMs, targetUris)` → Standbilder als JPEG
- `cancel()` und Ereignis `onProgress`

Die Auswertung (Winkel, Wiederholungen, Hinweise) steckt in `src/domain/form`.

Modell: `pose_landmarker_full.task` von Google MediaPipe, Apache License 2.0
(sha256 `4eaa5eb7a98365221087693fcc286334cf0858e2eb6e15b506aa4a7ecdcec4ad`).
