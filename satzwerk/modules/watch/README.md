# SatzwerkWatch

Lokales Expo-Modul: tauscht Daten mit der Uhr-App (`wear/`) über die Wearable Data Layer API aus.

- `putAsync(path, json, urgent)` legt ein DataItem ab (höchstens 100 KB). Gleicher Inhalt löst keine Übertragung aus.
- `opsAsync()` liest alle Änderungen der Uhr, `onOps` meldet neue. `settled()` nach dem Verarbeiten aufrufen.
- `statusAsync()` nennt verbundene Uhren und ob Satzwerk dort installiert ist.

Voraussetzung: Handy- und Uhr-App haben denselben Paketnamen und dieselbe Signatur. Auf anderen Plattformen fehlt das
Modul, `src/lib/watch-sync.ts` tut dann nichts.
