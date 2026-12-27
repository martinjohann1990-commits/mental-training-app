# Satzwerk für die Pixel Watch

Native Wear-OS-App (Kotlin, Compose for Wear OS), ab Wear OS 3 / Android 11. Eigenständiges Gradle-Projekt unter `android/`,
unabhängig vom Expo-Projekt der Handy-App.

**Funktionen:** Routine starten, Sätze abhaken, Werte mit der Krone ändern, Supersätze, Pausentimer mit Vibration,
Satz ergänzen, Workout beenden oder verwerfen, laufendes Workout auf dem Zifferblatt.

## Abgleich

- Handy → Uhr: DataItems `/satzwerk/state` (laufendes Workout, Quittungen), `/satzwerk/routines` und je Routine eine startfertige
  Vorlage `/satzwerk/routine/<id>`.
- Uhr → Handy: jede Änderung als eigenes DataItem `/satzwerk/op/<uhr>/<nummer>`. Es bleibt liegen, bis das Handy es quittiert hat.
  Angezeigt wird immer „Stand vom Handy + eigene unbestätigte Änderungen“, die Uhr braucht das Handy also nicht in der Nähe.
- Das Format steht in `src/domain/watch.ts` und `model/Model.kt`. `fixtures/` enthält gemeinsame Beispiele: `state.json` schreibt der
  Jest-Test, `ops.json` der Kotlin-Test, gelesen wird jeweils auf der anderen Seite. Nach gewollten Änderungen beide mit
  `UPDATE_FIXTURES=1` laufen lassen.

Voraussetzung: gleicher Paketname (`app.satzwerk`) und gleiche Signatur wie die Handy-App.

## Bauen und testen

```bash
cd wear/android && ./gradlew testDebugUnitTest   # Bilder der Bildschirme: app/build/shots
cd wear && npx eas-cli@latest build -p android --profile watch
```

`versionCode` (in `android/app/build.gradle`) muss kleiner bleiben als der der Handy-App: Dann lehnt das Handy eine versehentliche
Installation der Uhr-APK ab, statt Satzwerk damit zu überschreiben.
