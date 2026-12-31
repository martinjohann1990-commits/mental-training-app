# Satzwerk

Workout-Tracker für Android (Expo / React Native). Spezifikation: [`../SPEC.md`](../SPEC.md).

## Stand: Phase 1 ✅
- Grundgerüst: Expo SDK 58, TypeScript strict, expo-router (Tabs: Training · Übungen · Profil)
- Lokale Datenbank: expo-sqlite + Drizzle ORM mit Migrationen (`drizzle/`)
- Übungsbibliothek: 162 Standard- + 82 Kettlebell-Übungen (inkl. Komplexe/Flows), Suche (umlaut-tolerant), Filter nach Muskel, Gerät und „nur mein Equipment“
- Eigene Übungen anlegen, bearbeiten, löschen – inkl. eigener Komplexe
- Equipment-Profile („Home Gym“, „Studio“, beliebig viele): Geräte, Kettlebell-Stufen, Kurzhanteln (Bereich + 1,5-kg-Schritte), Stange + Scheibenbestand, SZ-Stange
- Einstellungen: kg/lbs, Dunkel/Hell/System (Standard: Dunkel)

## Stand: Phase 2 ✅
- Routinen anlegen/bearbeiten/duplizieren, in Ordnern organisieren
- Live-Workout: Sätze abhaken, Satztypen (Aufwärmen/Normal/Drop/Versagen), „Vorher“-Spalte mit Werten vom letzten Mal, RPE + Notiz pro Satz
- Pausentimer mit ±15 s, Benachrichtigung + Vibration (auch bei gesperrtem Handy)
- Supersätze/Zirkel (Pause erst nach der Runde)
- Intervall-Modi: EMOM, AMRAP, Intervall/Tabata mit Vollbild-Timer; Ergebnis wird als Sätze eingetragen
- Kettlebell-/Kurzhantel-Gewichte per Auswahl aus dem Equipment-Profil, Scheibenrechner für Langhantel
- Laufendes Workout übersteht das Schließen der App
- Abschluss mit Gefühl/Energie/Notiz, Workout-Detail, „Wiederholen“ und „Als Routine speichern“

## Stand: Phase 3 ✅
- Neue Tabs **Verlauf** (Liste nach Monaten + Kalender) und **Statistik**
- Statistik: Workouts, Trainingszeit, Volumen, Wochenserie; Volumen pro Woche (Säulen), Muskelgruppen-Verteilung, neueste Rekorde; Zeitraum 4/12/52 Wochen
- Pro Übung: Fortschritts-Chart (1RM geschätzt, Max. Gewicht, Volumen, Wdh./Dauer/Distanz je nach Typ), Bestwerte, Verlaufstabelle
- Rekord-Abzeichen 🏆 im Workout-Detail (ab der zweiten Einheit einer Übung)
- Wochen- und Monatsrückblicke mit Vergleich zum Vorzeitraum, Ø Gefühl/Energie, Top-Übungen, Rekorden

## Stand: Phase 4 ✅
- Körpermaße: 12 Standard-Maße + eigene Felder, ein Wert pro Tag und Feld, Datum wählbar, Verlauf mit Chart, Veränderung zum Vorwert und seit Beginn; cm/in bzw. kg/lbs je nach Einstellung
- Fototagebuch: Fotos aus Kamera/Galerie mit Pose (Vorne/Seite/Hinten/Sonstige), privat im App-Speicher, Gewicht des Tages dazu
- Vorher/Nachher: nebeneinander oder mit Schieberegler, Datum pro Seite wählbar
- App-Sperre (Fingerabdruck/Gesicht/PIN): Aus, nur Fototagebuch (Standard) oder ganze App; sperrt wieder nach Hintergrund
- Eigenes Foto/Video pro Übung (Video öffnet im System-Player)

## Stand: Phase 5 ✅
- Ziele: Kraft (Gewicht × mind. X Wdh. oder 1RM), Körpergewicht, Körpermaß, Serie einer Gewohnheit; Start = aktueller Stand, optionale Deadline, Fortschrittsbalken, Prognose per Trendlinie, nötiges Tempo pro Woche, Chart mit Ziellinie, automatische „Erreicht“-Markierung
- Gewohnheiten: Ja/Nein, Zahl mit Tagesziel, Trainingsfrequenz (automatisch aus Workouts); täglich oder x-mal pro Woche; Serien, Erfüllungsquote, Heatmap (Nachtragen per Antippen), tägliche Erinnerung
- Training-Tab: „Heute“ zum schnellen Abhaken + aktive Ziele

## Stand: Phase 6 ✅
- KI-Trainingsplan (Profil → KI-Trainingsplan oder Training → „KI“): Prompt aus Ziel, Erfahrung, Tagen, Dauer, Einschränkungen, Wünschen und aktivem Equipment (inkl. eigener Geräte); Übungsliste nur mit verfügbarem Equipment
- Teilen/Kopieren über das System-Menü; Satzwerk sendet selbst nichts an eine KI
- Import: toleranter JSON-Parser (Markdown, Text drumherum, Komma-Fehler), automatische Zuordnung zur Bibliothek, Vorschläge bei Mehrdeutigkeit, Neu anlegen/Weglassen, Gewichte rasten auf vorhandene KB/KH-Stufen ein, Wdh.-Bereiche als Hinweis
- Plan überarbeiten: Prompt mit aktuellem Plan + Verlaufszusammenfassung (Frequenz, Gefühl/Energie, Körpergewicht, Ziele, Trend & RPE je Übung); Ergebnis ersetzt den Plan oder wird neuer Ordner
- Außerdem: Tastatur verdeckt keine Felder mehr (Android edge-to-edge), eigenes Equipment mit Gewichten

## Stand: Phase 7 ✅ – alle Phasen abgeschlossen
- Backup (Einstellungen → Backup & Wiederherstellung): ZIP mit `data.json` (alle Tabellen roh, verlustfrei) + `photos/` (Fortschrittsfotos, Übungsmedien); Teilen-Menü zum Speichern in Google Drive o. ä.
- Wiederherstellen: Datei wählen → Prüfung (Format, App-Version, Tabellen) → Vorschau → alles in einer Transaktion ersetzen → Erinnerungen neu planen → App-Neustart
- Erinnerung auf dem Training-Tab, wenn das letzte Backup fehlt oder älter als 14 Tage ist („Später“ = 3 Tage Ruhe)

## Überarbeitung nach Phase 7

- **Übungen ändern** (Routine und Workout): ⇄ auf der Karte ersetzt eine Übung (ähnliche zuerst, abgehakte Sätze bleiben erhalten), „Ordnen“ sortiert per Ziehen, Pausenzeit direkt antippen, Löschen lässt sich rückgängig machen. Auswahl mit Muskel-/Equipment-Filter und zuletzt trainierten Übungen.
- **Routine überschreiben:** Weicht das Workout von der Routine ab, fragt die App beim Speichern (überschreiben / so lassen / als neue Routine). Haben sich nur Gewichte/Wdh. geändert, gibt es stattdessen einen Schalter. Nicht abgehakte Sätze zählen nicht als Änderung. Logik: `src/domain/routine-diff.ts`.
- **1RM & Empfehlungen:** geschätztes 1RM (Epley, bester Satz der letzten 90 Tage), Vorschlag fürs nächste Training, Gewichte je Wiederholungszahl, 1RM-Test, Aufwärmsätze – immer auf vorhandene Gewichte gerundet. Logik: `src/domain/strength.ts`.
- **Meine Gewichte** (Einstellungen): Kettlebells und Kurzhanteln einzeln auswählen, eigene Stufen ergänzen, gilt pro Equipment-Profil.
- **Startseite:** Wochenübersicht mit Serie, „Als Nächstes“ (Routinen reihum im zuletzt genutzten Ordner), geschätzte Dauer.
- Warnung bei ungespeicherten Änderungen, Standard-Pausenzeit, „Vorher“ getrennt nach Aufwärm- und Arbeitssätzen.

### Danach ergänzt

- **Pause überall:** Leiste und Signalton laufen in der ganzen App (`src/components/workout/rest-host.tsx`), nicht nur im Workout-Bildschirm.
- **Workouts nachträglich bearbeiten:** Sätze, Übungen, Datum, Startzeit, Dauer, Notizen (`src/app/workout/edit.tsx`). Läuft ein Workout über 3 Stunden, fragt der Abschluss nach der echten Dauer.
- **Letzte Gewichte vorausfüllen:** Beim Start einer Routine stehen die Gewichte aus dem letzten Workout *dieser* Routine drin; die Wdh. der Routine bleiben als Ziel. Nach einer Änderung an der Routine gelten zuerst deren Werte (`routines.updatedAt`). Abschaltbar in den Einstellungen.
- **Rekorde live:** Pokal und Hinweis direkt beim Abhaken (`src/domain/live-records.ts`).
- **Vorschläge nur mit vorhandenen Gewichten:** Fehlt das letzte Gewicht in „Meine Gewichte“, wird auf eine vorhandene Stufe mit gleichwertigen Wdh. ausgewichen.
- **Wochenziele je Muskelgruppe:** Sätze pro Woche mit Fortschritt auf Startseite und Statistik (`src/domain/muscle-goals.ts`, `src/app/muscle-goals.tsx`). Hauptmuskel zählt 1, Hilfsmuskeln ½.
- **Routinen ordnen:** Eingeklappte Ordner bleiben zu; Reihenfolge von Routinen (auch zwischen Ordnern) und Ordnern per Ziehen (`src/components/routine-order-sheet.tsx`). „Als Nächstes“ folgt dieser Reihenfolge.
- **Übungsseite:** Reiter „Fortschritt“ (1RM, Diagramm, Bestwerte) und „Ausführung & Info“.
- **Verlauf:** Suche nach Workout, Übung, Notiz und Monat (`src/domain/workout-search.ts`), Dauer in Minuten.
- **Automatisches Backup:** täglich oder wöchentlich in einen selbst gewählten Ordner auf dem Handy, die letzten 5 bleiben (`src/lib/auto-backup.ts`). Fotos über 40 MB werden dabei ausgelassen, dann erinnert die App weiter an ein manuelles Backup.

### Technik-Check und Mentaltraining (1.3.0)

- **Technik-Check per Video:** filmen oder Video wählen → Körperpunkte je Bild (MediaPipe, lokales Modul `modules/pose`) → Winkel, Wiederholungen und Regeln je Übungsart (`src/domain/form`) → Hinweise mit Standbild und Strichfigur. Läuft komplett auf dem Handy; gespeichert werden Ergebnis und Standbilder, nicht das Video. Unterstützt sind 11 Bewegungsarten (`PROFILE_BY_EXERCISE`), eigene Übungen ordnet man selbst zu. Rundrücken ist mit diesen Punkten nicht erkennbar und wird nicht bewertet.
- Grenzwerte in `src/domain/form/profiles.ts` sind an berechneten Bewegungen geprüft (`src/domain/form/__tests__/person.ts`), nicht an echten Videos.
- **Mentaltraining (WOOP):** Wunsch, Ergebnis, Hindernis, Wenn-dann-Plan in vier Schritten; geführte Vorstellung (gut 2 Minuten), Tagesfrage, Erinnerung, Karte auf der Startseite (`src/domain/woop.ts`, `src/app/mental`).

### Pixel Watch (1.4.0)

Eigene Uhr-App unter [`wear/`](wear/README.md): Routinen starten, Sätze abhaken und Pausen am Handgelenk, auch ohne Handy in der Nähe.
Handy-Seite: Modul `modules/watch`, Regeln in `src/domain/watch.ts`, Ablauf in `src/lib/watch-sync.ts`, Status unter
Einstellungen → Pixel Watch.

### Zeiten, Bausteine und fertige Workouts (1.5.0)

- **Stoppuhr je Satz**: zählt hoch oder von einer Vorgabe herunter, läuft auf Zeitstempeln (auch im Hintergrund), lässt sich anhalten und startet danach die Pause. Gemessene Satzzeiten an Wiederholungssätzen sind reine Notiz: Sie landen weder in Routinen noch in Rekorden (`withoutSetTime`, `holdTime`).
- **Cardio** als eigene Erfassungsart: Distanz und Zeit mit Tempo je Gerät (`src/domain/cardio.ts`), Bestzeiten je Distanz. Ruderergometer mit Split je 500 m und Watt (2,80 / (s/m)³).
- **Bausteine** (Warm-up, Finisher, Cool-down) in `src/data/library.ts`: in Routinen und im laufenden Workout einfügbar. Ablauf geführt, Intervall, EMOM, AMRAP oder auf Zeit (`src/domain/block.ts`, `block-runner.tsx`). Aufwärmsätze zählen nicht ins Volumen.
- **Fertige Workouts und Pläne** (`/library`) mit Filter nach Equipment, Dauer und Niveau. Pläne werden als Ordner mit Routinen angelegt.
- Die Uhr zeigt Bausteine als normale Übungen; das Format hat sich nicht geändert, die Uhr-App bleibt 1.0.1.

## APK / Updates
- APK-Builds über EAS (`eas.json`, Profil `preview`), Projekt: https://expo.dev/accounts/martinjo90/projects/satzwerk
- Updates ohne Neuinstallation über EAS Update (Kanal `preview`), solange keine neuen nativen Module dazukommen
- Ab 1.2.0: Berechtigung für genaue Alarme – das Pausenende wird als Wecker-Alarm geplant und kommt auch bei gesperrtem Handy pünktlich
- Ab 1.3.0: natives Modul für die Posenerkennung (neue APK nötig), dadurch mindestens Android 9
- `version` in `app.json` = Runtime-Version: bei neuen nativen Modulen erhöhen und neue APK bauen

## Auf dem Android-Handy testen (Expo Go)
1. **Expo Go** aus dem Play Store installieren.
2. Repo klonen, Branch auschecken, dann:
   ```bash
   cd satzwerk
   npm install
   npx expo start
   ```
3. QR-Code im Terminal mit Expo Go scannen (Handy und Rechner im selben WLAN; sonst `npx expo start --tunnel`).

## Entwicklung
```bash
npm test             # Unit-Tests (Jest)
npm run typecheck    # TypeScript
npm run lint         # ESLint
npm run db:generate  # neue Migration nach Änderung an src/db/schema.ts
npm run web          # Web-Version (nur für automatisierte Tests)
```

## Struktur
```
src/app/        Screens (expo-router)
src/components/ UI-Bausteine
src/data/       Mitgelieferte Übungen
src/db/         Schema, Client, Seed, Repositories
src/domain/     Reine Logik (getestet): Kataloge, Equipment, Filter
src/stores/     Zustand-Stores (Einstellungen)
src/theme/      Farben (Signal-Orange), Theme-Hook
drizzle/        Generierte SQL-Migrationen
```
