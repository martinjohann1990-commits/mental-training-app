import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DEFAULT_INTERVALS, describeInterval } from '@/domain/interval';
import type { EquipmentConfig } from '@/domain/equipment';
import { calculatePlates } from '@/domain/plates';
import { formatDuration, formatWeight, fromDisplayWeight, toDisplayWeight, type Unit } from '@/domain/units';
import type { DraftExercise, DraftSet, IntervalConfig } from '@/domain/workout';
import { formatDecimal, parseDecimal } from '@/lib/number';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { Sheet, SheetItem } from '../sheet';
import { AppText, Button, Chip, ChipRow, Segmented, TextField, ToggleRow } from '../ui';
import { DurationCell } from './inputs';

export const REST_OPTIONS = [0, 30, 45, 60, 90, 120, 150, 180, 240, 300];

/** Gewichtsauswahl aus den vorhandenen Stufen (Kettlebells, Kurzhanteln, eigene Geräte) plus freie Eingabe. */
export function WeightPickerSheet({
  visible,
  onClose,
  options,
  value,
  last,
  suggested,
  unit,
  onPick,
  title,
  following,
  onFollowingChange,
}: {
  visible: boolean;
  onClose: () => void;
  options: number[];
  value: number | null;
  /** Gewicht vom letzten Mal. */
  last: number | null;
  suggested: number | null;
  unit: Unit;
  onPick: (kg: number | null) => void;
  title: string;
  following: boolean;
  onFollowingChange: (v: boolean) => void;
}) {
  const [custom, setCustom] = useState('');
  const is = (a: number | null, b: number | null) => a !== null && b !== null && Math.abs(a - b) < 0.01;
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      {(last !== null || suggested !== null) && (
        <View style={{ marginBottom: spacing.lg }}>
          <ChipRow>
            {suggested !== null && <Chip icon="trending-up" label={`Vorschlag ${formatWeight(suggested, unit)}`} selected={is(value, suggested)} onPress={() => onPick(suggested)} />}
            {last !== null && !is(last, suggested) && <Chip icon="history" label={`Zuletzt ${formatWeight(last, unit)}`} selected={is(value, last)} onPress={() => onPick(last)} />}
          </ChipRow>
        </View>
      )}
      <AppText variant="label" muted style={{ marginBottom: spacing.sm }}>
        Meine Gewichte
      </AppText>
      <ChipRow>
        {options.map((w) => (
          <Chip key={w} label={formatWeight(w, unit)} selected={is(value, w)} onPress={() => onPick(w)} />
        ))}
      </ChipRow>
      <ToggleRow label="Folgende Sätze mitändern" hint="Nur offene Sätze ohne oder mit demselben Gewicht" value={following} onChange={onFollowingChange} />
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <TextField label={`Anderes Gewicht (${unit})`} keyboardType="decimal-pad" value={custom} onChangeText={setCustom} placeholder="z. B. 18" />
        </View>
        <Button
          title="OK"
          variant="secondary"
          disabled={parseDecimal(custom) === null}
          onPress={() => {
            onPick(fromDisplayWeight(parseDecimal(custom)!, unit));
            setCustom('');
          }}
        />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: spacing.sm }}>
        <Button title="Gewicht leeren" variant="ghost" small onPress={() => onPick(null)} />
        <Button
          title="Stufen bearbeiten"
          icon="tune-variant"
          variant="ghost"
          small
          onPress={() => {
            onClose();
            router.push('/settings/weights');
          }}
        />
      </View>
    </Sheet>
  );
}

export function SetDetailSheet({
  visible,
  onClose,
  set,
  onPatch,
  onDelete,
  showRpe,
  showTime,
  onStartTimer,
}: {
  visible: boolean;
  onClose: () => void;
  set: DraftSet | undefined;
  onPatch: (patch: Partial<DraftSet>) => void;
  onDelete: () => void;
  showRpe: boolean;
  /** Satzzeit eintragen; nur bei Übungen ohne eigenes Zeitfeld. */
  showTime: boolean;
  onStartTimer?: () => void;
}) {
  if (!set) return null;
  return (
    <Sheet visible={visible} onClose={onClose} title="Satz-Details">
      <Segmented
        options={[
          { value: 'warmup', label: 'Aufw.' },
          { value: 'normal', label: 'Normal' },
          { value: 'drop', label: 'Drop' },
          { value: 'failure', label: 'Versagen' },
        ]}
        value={set.type}
        onChange={(type) => onPatch({ type })}
      />
      {showRpe && (
        <>
          <AppText variant="label" muted style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
            RPE (Anstrengung, optional)
          </AppText>
          <ChipRow>
            {[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map((r) => (
              <Chip
                key={r}
                label={formatDecimal(r)}
                selected={set.rpe === r}
                onPress={() => onPatch({ rpe: set.rpe === r ? null : r })}
              />
            ))}
          </ChipRow>
          <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
            10 = nichts mehr drin · 8 = noch 2 Wdh. möglich
          </AppText>
        </>
      )}
      {showTime && (
        <View style={{ marginTop: spacing.lg, gap: spacing.xs }}>
          <AppText variant="label" muted>
            Satzzeit (Min:Sek, optional)
          </AppText>
          <DurationCell accessibilityLabel="Satzzeit" value={set.duration} onChange={(duration) => onPatch({ duration })} />
        </View>
      )}
      {onStartTimer && !set.completed && (
        <View style={{ marginTop: spacing.md }}>
          <Button title="Stoppuhr für diesen Satz starten" icon="timer-play-outline" variant="secondary" small onPress={onStartTimer} />
        </View>
      )}
      <View style={{ marginTop: spacing.lg }}>
        <TextField
          label="Notiz zum Satz"
          value={set.note}
          onChangeText={(note) => onPatch({ note })}
          placeholder="z. B. Griff war rutschig"
        />
      </View>
      <View style={{ gap: spacing.sm, marginTop: spacing.lg }}>
        <Button title="Fertig" onPress={onClose} />
        <Button title="Satz löschen" icon="trash-can-outline" variant="danger" onPress={onDelete} />
      </View>
    </Sheet>
  );
}

export function ExerciseMenuSheet({
  visible,
  onClose,
  exercise,
  name,
  canReorder,
  linkedWithNext,
  hasNext,
  showPlates,
  showOneRepMax,
  canWarmup,
  canFilm,
  initialView = 'main',
  onAction,
}: {
  visible: boolean;
  onClose: () => void;
  exercise: DraftExercise | undefined;
  name: string;
  canReorder: boolean;
  linkedWithNext: boolean;
  hasNext: boolean;
  showPlates: boolean;
  showOneRepMax: boolean;
  canWarmup: boolean;
  canFilm: boolean;
  /** Direkt eine Unteransicht öffnen (z. B. Pausenzeit über die Karte). */
  initialView?: 'main' | 'rest' | 'interval';
  onAction: (
    a:
      | { type: 'note'; note: string }
      | { type: 'rest'; seconds: number }
      | { type: 'interval'; config: IntervalConfig | null }
      | { type: 'superset' | 'replace' | 'reorder' | 'onerm' | 'warmup' | 'remove' | 'plates' | 'details' | 'film' },
  ) => void;
}) {
  const c = useColors();
  const [view, setView] = useState<'main' | 'rest' | 'note' | 'interval'>(initialView);
  const [note, setNote] = useState('');
  const [interval, setIntervalCfg] = useState<IntervalConfig>(DEFAULT_INTERVALS.emom);
  if (!exercise) return null;
  // Direkt geöffnete Unteransichten schließen nach der Auswahl, sonst geht es zurück ins Menü.
  const back = () => (initialView === 'main' ? setView('main') : onClose());
  const num = (v: string, fallback: number) => {
    const n = parseInt(v, 10);
    return Number.isFinite(n) && n > 0 ? n : fallback;
  };

  return (
    <Sheet visible={visible} onClose={onClose} title={name}>
      {view === 'main' && (
        <>
          <SheetItem icon="swap-horizontal" label="Übung ersetzen" hint="Sätze, Wdh. und Pause bleiben" onPress={() => onAction({ type: 'replace' })} />
          {canReorder && <SheetItem icon="sort" label="Übungen ordnen" onPress={() => onAction({ type: 'reorder' })} />}
          {showOneRepMax && <SheetItem icon="trophy-outline" label="1RM & Empfehlungen" hint="Passende Gewichte für dein Ziel" onPress={() => onAction({ type: 'onerm' })} />}
          {canWarmup && <SheetItem icon="fire" label="Aufwärmsätze einfügen" hint="40 / 60 / 80 % vom Arbeitsgewicht" onPress={() => onAction({ type: 'warmup' })} />}
          <SheetItem
            icon="note-edit-outline"
            label={exercise.note ? 'Notiz bearbeiten' : 'Notiz hinzufügen'}
            onPress={() => {
              setNote(exercise.note);
              setView('note');
            }}
          />
          <SheetItem
            icon="timer-sand"
            label="Pausenzeit"
            hint={exercise.restSeconds > 0 ? formatDuration(exercise.restSeconds) : 'Aus'}
            onPress={() => setView('rest')}
          />
          {hasNext && (
            <SheetItem
              icon={linkedWithNext ? 'link-variant-off' : 'link-variant'}
              label={linkedWithNext ? 'Supersatz mit nächster Übung lösen' : 'Supersatz mit nächster Übung'}
              hint="Pause erst nach der letzten Übung der Runde"
              onPress={() => onAction({ type: 'superset' })}
            />
          )}
          <SheetItem
            icon="timer-outline"
            label="Intervall-Modus"
            hint={exercise.interval ? describeInterval(exercise.interval) : 'EMOM, AMRAP, Intervall/Tabata'}
            onPress={() => {
              setIntervalCfg(exercise.interval ?? DEFAULT_INTERVALS.emom);
              setView('interval');
            }}
          />
          {showPlates && <SheetItem icon="calculator-variant-outline" label="Scheibenrechner" onPress={() => onAction({ type: 'plates' })} />}
          {canFilm && <SheetItem icon="video-outline" label="Technik filmen" hint="Hinweise zur Ausführung" onPress={() => onAction({ type: 'film' })} />}
          <SheetItem icon="information-outline" label="Details & Verlauf" onPress={() => onAction({ type: 'details' })} />
          <SheetItem icon="trash-can-outline" label="Übung entfernen" danger onPress={() => onAction({ type: 'remove' })} />
        </>
      )}

      {view === 'rest' && (
        <>
          <ChipRow>
            {REST_OPTIONS.map((s) => (
              <Chip
                key={s}
                label={s === 0 ? 'Aus' : formatDuration(s)}
                selected={exercise.restSeconds === s}
                onPress={() => {
                  onAction({ type: 'rest', seconds: s });
                  back();
                }}
              />
            ))}
          </ChipRow>
          <Button title="Zurück" variant="ghost" small onPress={() => back()} />
        </>
      )}

      {view === 'note' && (
        <View style={{ gap: spacing.md }}>
          <TextField value={note} onChangeText={setNote} multiline placeholder="z. B. Sitzhöhe 4, enger Griff" autoFocus />
          <Button
            title="Speichern"
            onPress={() => {
              onAction({ type: 'note', note: note.trim() });
              back();
            }}
          />
        </View>
      )}

      {view === 'interval' && (
        <View style={{ gap: spacing.md }}>
          <Segmented
            options={[
              { value: 'emom', label: 'EMOM' },
              { value: 'amrap', label: 'AMRAP' },
              { value: 'tabata', label: 'Intervall' },
            ]}
            value={interval.mode}
            onChange={(m) => setIntervalCfg(DEFAULT_INTERVALS[m])}
          />
          <AppText variant="caption" muted>
            {interval.mode === 'emom'
              ? 'Jede Minute startet eine neue Runde. Rest der Minute = Pause.'
              : interval.mode === 'amrap'
                ? 'So viele Wiederholungen/Runden wie möglich in der Zeit.'
                : 'Feste Arbeits- und Pausenphasen, z. B. 20 s / 10 s × 8 (Tabata).'}
          </AppText>
          {interval.mode === 'emom' && (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField label="Minuten" keyboardType="number-pad" defaultValue={String(interval.minutes)}
                  onChangeText={(v) => setIntervalCfg({ ...interval, minutes: num(v, interval.minutes) })} />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="Wdh. pro Minute" keyboardType="number-pad" defaultValue={interval.repsPerMinute ? String(interval.repsPerMinute) : ''}
                  onChangeText={(v) => setIntervalCfg({ ...interval, repsPerMinute: parseInt(v, 10) > 0 ? parseInt(v, 10) : null })} />
              </View>
            </View>
          )}
          {interval.mode === 'amrap' && (
            <TextField label="Minuten" keyboardType="number-pad" defaultValue={String(interval.minutes)}
              onChangeText={(v) => setIntervalCfg({ ...interval, minutes: num(v, interval.minutes) })} />
          )}
          {interval.mode === 'tabata' && (
            <View style={{ flexDirection: 'row', gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField label="Arbeit (s)" keyboardType="number-pad" defaultValue={String(interval.workSeconds)}
                  onChangeText={(v) => setIntervalCfg({ ...interval, workSeconds: num(v, interval.workSeconds) })} />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="Pause (s)" keyboardType="number-pad" defaultValue={String(interval.restSeconds)}
                  onChangeText={(v) => { const n = parseInt(v, 10); setIntervalCfg({ ...interval, restSeconds: Number.isFinite(n) && n >= 0 ? n : interval.restSeconds }); }} />
              </View>
              <View style={{ flex: 1 }}>
                <TextField label="Runden" keyboardType="number-pad" defaultValue={String(interval.rounds)}
                  onChangeText={(v) => setIntervalCfg({ ...interval, rounds: num(v, interval.rounds) })} />
              </View>
            </View>
          )}
          <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: c.surfaceAlt }}>
            <AppText style={{ fontWeight: '700' }}>{describeInterval(interval)}</AppText>
          </View>
          <Button title="Übernehmen" onPress={() => { onAction({ type: 'interval', config: interval }); back(); }} />
          {exercise.interval && (
            <Button title="Intervall-Modus entfernen" variant="danger" onPress={() => { onAction({ type: 'interval', config: null }); back(); }} />
          )}
          <Button title="Zurück" variant="ghost" small onPress={() => back()} />
        </View>
      )}
    </Sheet>
  );
}

export function PlateCalculatorSheet({
  visible,
  onClose,
  initialKg,
  equipment,
  unit,
}: {
  visible: boolean;
  onClose: () => void;
  initialKg: number | null;
  equipment: EquipmentConfig;
  unit: Unit;
}) {
  const c = useColors();
  const [text, setText] = useState(initialKg ? formatDecimal(toDisplayWeight(initialKg, unit)) : '');
  const parsed = parseDecimal(text);
  const targetKg = parsed !== null ? fromDisplayWeight(parsed, unit) : null;
  const result = targetKg !== null ? calculatePlates(targetKg, equipment.barbell.barWeight, equipment.barbell.plates) : null;
  const maxPlate = Math.max(1, ...equipment.barbell.plates.map((p) => p.weight));

  return (
    <Sheet visible={visible} onClose={onClose} title="Scheibenrechner">
      <TextField label={`Zielgewicht (${unit})`} keyboardType="decimal-pad" value={text} onChangeText={setText} />
      <AppText variant="caption" muted style={{ marginTop: spacing.xs }}>
        Stange {formatWeight(equipment.barbell.barWeight, unit)} · Scheiben aus deinem aktiven Equipment-Profil
      </AppText>
      {result && (
        <View style={{ marginTop: spacing.lg, gap: spacing.md }}>
          <AppText variant="label" muted>
            Pro Seite
          </AppText>
          {result.perSide.length === 0 ? (
            <AppText>Nur die Stange.</AppText>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, minHeight: 110 }}>
              <View style={{ width: 28, height: 10, backgroundColor: c.textMuted, borderRadius: 2 }} />
              {result.perSide.flatMap((p) =>
                Array.from({ length: p.count }, (_, i) => (
                  <View
                    key={`${p.weight}-${i}`}
                    accessibilityLabel={`${formatDecimal(p.weight)} Kilogramm`}
                    style={{
                      width: 16,
                      height: 40 + 70 * (p.weight / maxPlate),
                      backgroundColor: c.accent,
                      opacity: 0.55 + 0.45 * (p.weight / maxPlate),
                      borderRadius: 3,
                    }}
                  />
                )),
              )}
            </View>
          )}
          {result.perSide.map((p) => (
            <AppText key={p.weight}>
              {p.count} × {formatDecimal(p.weight)} kg
            </AppText>
          ))}
          {result.missing > 0.001 && (
            <AppText style={{ color: c.danger }}>
              Mit deinem Bestand erreichbar: {formatWeight(result.achieved, unit)} (fehlen {formatWeight(result.missing, unit)})
            </AppText>
          )}
        </View>
      )}
      <View style={{ marginTop: spacing.lg }}>
        <Button title="Schließen" variant="secondary" onPress={onClose} />
      </View>
    </Sheet>
  );
}
