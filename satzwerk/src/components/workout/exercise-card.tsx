import { Pressable, StyleSheet, View } from 'react-native';

import type { ExerciseRow } from '@/db/schema';
import { describeInterval } from '@/domain/interval';
import { formatDuration, formatWeight, fromDisplayWeight, toDisplayWeight, type Unit } from '@/domain/units';
import type { LiveRecord } from '@/domain/live-records';
import type { Suggestion } from '@/domain/strength';
import { type DraftExercise, type DraftSet, fieldsFor, SET_TYPES, type SetValues } from '@/domain/workout';
import { formatDecimal } from '@/lib/number';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { exerciseIcon } from '../icons';
import { AppText, Button, Icon, type IconName } from '../ui';
import { DurationCell, NumberCell, PickerCell } from './inputs';

/** log = gespeichertes Workout nachträglich bearbeiten. */
export type CardMode = 'workout' | 'routine' | 'log';

type Props = {
  mode: CardMode;
  exercise: DraftExercise;
  info: ExerciseRow | undefined;
  unit: Unit;
  /** Werte vom letzten Mal, je Satz bereits zugeordnet. */
  previous?: (SetValues | null)[];
  suggestion?: Suggestion | null;
  /** Sätze mit neuem Bestwert. */
  records?: ReadonlyMap<string, LiveRecord>;
  canWarmup?: boolean;
  /** Feste Gewichtsstufen (KB/KH) → Gewichtsfeld öffnet Auswahl. */
  hasWeightOptions?: boolean;
  supersetLabel?: string | null;
  onOpenMenu: () => void;
  onOpenDetails: () => void;
  onReplace: () => void;
  onEditRest: () => void;
  onOpenOneRepMax: () => void;
  onWarmup: () => void;
  onOpenSet: (setKey: string) => void;
  onPickWeight: (setKey: string) => void;
  onPatchSet: (setKey: string, patch: Partial<DraftSet>) => void;
  onAddSet: () => void;
  onRemoveSet?: (setKey: string) => void;
  onToggleSet?: (setKey: string) => void;
  onStartInterval?: () => void;
};

const FIELD_LABEL: Record<keyof SetValues, string> = {
  weight: 'kg',
  reps: 'Wdh.',
  repsRight: 'R',
  duration: 'Zeit',
  distance: 'm',
};

export function formatSetValues(s: SetValues, fields: (keyof SetValues)[], unit: Unit): string {
  const parts: string[] = [];
  for (const f of fields) {
    const v = s[f];
    if (v === null || v === undefined) continue;
    if (f === 'weight') parts.push(formatWeight(v, unit));
    else if (f === 'reps') parts.push(fields.includes('repsRight') ? `L${v}` : `× ${v}`);
    else if (f === 'repsRight') parts.push(`R${v}`);
    else if (f === 'duration') parts.push(formatDuration(v));
    else if (f === 'distance') parts.push(`${formatDecimal(v)} m`);
  }
  return parts.join(' ');
}

export function ExerciseCard(props: Props) {
  const { mode, exercise, info, unit, previous, supersetLabel } = props;
  const c = useColors();
  const loggingType = info?.loggingType ?? 'weight_reps';
  const fields = fieldsFor(loggingType);
  const isBodyweight = loggingType === 'bodyweight_reps';
  let workingIndex = 0;

  const allDone = mode === 'workout' && exercise.sets.length > 0 && exercise.sets.every((s) => s.completed);
  const name = info?.name ?? 'Unbekannte Übung';
  const { suggestion } = props;

  return (
    <View style={[styles.card, { backgroundColor: c.surface, borderColor: allDone ? c.success : supersetLabel ? c.accent : c.border }]}>
      {supersetLabel && (
        <AppText variant="caption" accent style={{ fontWeight: '800' }}>
          {supersetLabel}
        </AppText>
      )}
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}: Details und Verlauf`}
          onPress={props.onOpenDetails}
          style={({ pressed }) => [styles.titleRow, { opacity: pressed ? 0.6 : 1 }]}>
          <View style={[styles.tile, { backgroundColor: allDone ? c.successMuted : c.accentMuted }]}>
            <Icon name={allDone ? 'check-bold' : info ? exerciseIcon(info.primaryMuscle, info.equipment) : 'help'} size={20} color={allDone ? c.success : c.accent} />
          </View>
          <AppText variant="heading" numberOfLines={2} style={{ flex: 1 }}>
            {name}
          </AppText>
        </Pressable>
        <HeaderButton icon="swap-horizontal" label={`${name} ersetzen`} onPress={props.onReplace} />
        <HeaderButton icon="dots-vertical" label={`Optionen für ${name}`} onPress={props.onOpenMenu} />
      </View>

      <View style={styles.pills}>
        <Pill icon="timer-sand" text={exercise.restSeconds > 0 ? formatDuration(exercise.restSeconds) : 'Keine Pause'} label={`Pausenzeit für ${name} ändern`} onPress={props.onEditRest} />
        {exercise.interval && <Pill icon="timer-outline" text={describeInterval(exercise.interval)} label="Intervall-Modus ändern" onPress={props.onOpenMenu} />}
        {suggestion && (
          <Pill
            icon={suggestion.reason === 'progress' || suggestion.reason === 'reps' ? 'trending-up' : 'target'}
            text={`${formatWeight(suggestion.weight, unit)} × ${suggestion.reps}`}
            label={`Vorschlag für ${name}: ${formatWeight(suggestion.weight, unit)} mal ${suggestion.reps}`}
            onPress={props.onOpenOneRepMax}
            accent
          />
        )}
      </View>

      {exercise.note ? (
        <AppText variant="caption" muted style={{ fontStyle: 'italic' }}>
          {exercise.note}
        </AppText>
      ) : null}

      {exercise.interval && mode === 'workout' && props.onStartInterval && (
        <Button title={`${describeInterval(exercise.interval)} starten`} icon="timer-outline" small onPress={props.onStartInterval} />
      )}

      <View style={styles.row}>
        <AppText variant="caption" muted style={styles.colSet}>
          Satz
        </AppText>
        {mode === 'workout' && (
          <AppText variant="caption" muted style={styles.colPrev}>
            Vorher
          </AppText>
        )}
        {fields.map((f) => (
          <AppText key={f} variant="caption" muted style={styles.colField}>
            {f === 'weight' ? (isBodyweight ? `+${unit}` : unit) : f === 'reps' && fields.includes('repsRight') ? 'L' : FIELD_LABEL[f]}
          </AppText>
        ))}
        {props.onRemoveSet && <View style={mode === 'workout' ? styles.colX : styles.colCheck} />}
        {mode === 'workout' && <View style={styles.colCheck} />}
      </View>

      {exercise.sets.map((s, i) => {
        const prev = previous?.[i];
        const record = props.records?.has(s.key);
        const label = s.type === 'normal' ? String(++workingIndex) : SET_TYPES[s.type].short;
        const rowBg = s.completed ? c.successMuted : 'transparent';
        return (
          <View key={s.key} style={[styles.row, { backgroundColor: rowBg, borderRadius: radius.sm }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`Satz ${i + 1}, ${SET_TYPES[s.type].label}${s.rpe !== null ? `, RPE ${formatDecimal(s.rpe)}` : ''} – Typ, RPE und Notiz`}
              hitSlop={4}
              onPress={() => props.onOpenSet(s.key)}
              style={[styles.colSet, styles.setNumber, { backgroundColor: c.surfaceAlt }]}>
              <AppText
                style={{
                  fontWeight: '800',
                  textAlign: 'center',
                  fontSize: 15,
                  color: s.type === 'normal' ? c.text : s.type === 'warmup' ? c.warning : c.danger,
                }}>
                {label}
              </AppText>
              {(s.rpe !== null || !!s.note) && (
                <AppText variant="caption" muted style={{ textAlign: 'center', fontSize: 10, lineHeight: 11 }}>
                  {s.rpe !== null ? `@${formatDecimal(s.rpe)}` : '✎'}
                </AppText>
              )}
            </Pressable>
            {mode === 'workout' && (
              <Pressable
                accessibilityLabel="Werte vom letzten Mal übernehmen"
                disabled={!prev}
                onPress={() => prev && props.onPatchSet(s.key, { weight: prev.weight, reps: prev.reps, repsRight: prev.repsRight, duration: prev.duration, distance: prev.distance })}
                style={styles.colPrev}>
                <AppText variant="caption" muted numberOfLines={2} style={{ textAlign: 'center' }}>
                  {prev ? formatSetValues(prev, fields, unit) : '–'}
                </AppText>
              </Pressable>
            )}
            {fields.map((f) => {
              const a11y = `${FIELD_LABEL[f]} Satz ${i + 1}`;
              const prevV = prev?.[f] ?? null;
              if (f === 'weight') {
                if (props.hasWeightOptions) {
                  return (
                    <View key={f} style={styles.colField}>
                      <PickerCell
                        accessibilityLabel={`Gewicht Satz ${i + 1}`}
                        label={s.weight !== null ? formatDecimal(toDisplayWeight(s.weight, unit)) : null}
                        placeholder={prevV !== null ? formatDecimal(toDisplayWeight(prevV, unit)) : '–'}
                        completed={s.completed}
                        onPress={() => props.onPickWeight(s.key)}
                      />
                    </View>
                  );
                }
                return (
                  <View key={f} style={styles.colField}>
                    <NumberCell
                      accessibilityLabel={`Gewicht Satz ${i + 1}`}
                      value={s.weight !== null ? toDisplayWeight(s.weight, unit) : null}
                      placeholder={prevV !== null ? formatDecimal(toDisplayWeight(prevV, unit)) : '0'}
                      completed={s.completed}
                      allowNegative={isBodyweight}
                      onChange={(v) => props.onPatchSet(s.key, { weight: v === null ? null : fromDisplayWeight(v, unit) })}
                    />
                  </View>
                );
              }
              if (f === 'duration') {
                return (
                  <View key={f} style={styles.colField}>
                    <DurationCell
                      accessibilityLabel={a11y}
                      value={s.duration}
                      placeholder={prevV !== null ? formatDuration(prevV) : undefined}
                      completed={s.completed}
                      onChange={(v) => props.onPatchSet(s.key, { duration: v })}
                    />
                  </View>
                );
              }
              return (
                <View key={f} style={styles.colField}>
                  <NumberCell
                    accessibilityLabel={a11y}
                    value={s[f]}
                    integer={f !== 'distance'}
                    placeholder={prevV !== null ? formatDecimal(prevV) : '0'}
                    completed={s.completed}
                    onChange={(v) => props.onPatchSet(s.key, { [f]: v })}
                  />
                </View>
              );
            })}
            {props.onRemoveSet && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Satz ${i + 1} entfernen`}
                hitSlop={4}
                onPress={() => props.onRemoveSet?.(s.key)}
                style={[mode === 'workout' ? styles.colX : styles.colCheck, styles.check, { backgroundColor: 'transparent' }]}>
                <Icon name="close" size={20} color={c.textMuted} />
              </Pressable>
            )}
            {mode === 'workout' && props.onToggleSet && (
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: s.completed }}
                accessibilityLabel={`Satz ${i + 1} abhaken${record ? ', neuer Rekord' : ''}`}
                onPress={() => props.onToggleSet?.(s.key)}
                style={[styles.colCheck, styles.check, { backgroundColor: record ? c.warning : s.completed ? c.success : c.surfaceAlt }]}>
                <Icon name={record ? 'trophy' : 'check-bold'} size={18} color={s.completed ? c.background : c.textMuted} />
              </Pressable>
            )}
          </View>
        );
      })}

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <Button title="Satz hinzufügen" icon="plus" variant="secondary" small style={{ flex: 1 }} onPress={props.onAddSet} />
        {props.canWarmup && <Button title="Aufwärmen" icon="fire" variant="secondary" small onPress={props.onWarmup} />}
      </View>
    </View>
  );
}

function HeaderButton({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const c = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => ({ padding: 8, opacity: pressed ? 0.5 : 1 })}>
      <Icon name={icon} color={c.textMuted} />
    </Pressable>
  );
}

/** Antippbare Kurzinfo unter dem Übungsnamen. */
function Pill({ icon, text, label, onPress, accent }: { icon: IconName; text: string; label: string; onPress: () => void; accent?: boolean }) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={{ top: 6, bottom: 6 }}
      style={({ pressed }) => [styles.pill, { backgroundColor: accent ? c.accentMuted : c.surfaceAlt, opacity: pressed ? 0.6 : 1 }]}>
      <Icon name={icon} size={14} color={accent ? c.accent : c.textMuted} />
      <AppText variant="caption" accent={accent} muted={!accent} style={{ fontWeight: '700' }}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.lg, padding: spacing.md, gap: spacing.sm, borderWidth: 1 },
  header: { flexDirection: 'row', alignItems: 'center' },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  tile: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill },
  setNumber: { height: 34, borderRadius: radius.sm, justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 3, paddingHorizontal: 2 },
  colSet: { width: 34, alignItems: 'center', textAlign: 'center' },
  colPrev: { flex: 1.3, minWidth: 0, alignItems: 'center', textAlign: 'center' },
  colField: { flex: 1, minWidth: 0, alignItems: 'stretch', textAlign: 'center' },
  colCheck: { width: 40 },
  colX: { width: 26 },
  check: { height: 38, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
});
