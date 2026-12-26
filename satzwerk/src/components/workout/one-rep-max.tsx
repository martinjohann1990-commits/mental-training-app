import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { estimate1RM } from '@/domain/stats';
import { type OneRepMax, oneRepMaxTest, percentOf1RM, recommendWeight, type Suggestion, type WeightRule } from '@/domain/strength';
import { formatWeight, fromDisplayWeight, type Unit } from '@/domain/units';
import { parseDecimal } from '@/lib/number';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { Sheet } from '../sheet';
import { AppText, Button, Segmented, TextField } from '../ui';

const ZONES = [
  { title: 'Maximalkraft', reps: [1, 2, 3, 5] },
  { title: 'Muskelaufbau', reps: [6, 8, 10, 12] },
  { title: 'Kraftausdauer', reps: [15, 20] },
];

export function suggestionReason(s: Suggestion, unit: Unit): string {
  switch (s.reason) {
    case 'progress':
      return 'Letztes Mal alle Sätze geschafft – Zeit für mehr Gewicht.';
    case 'reps':
      return s.nextWeight
        ? `Der Sprung auf ${formatWeight(s.nextWeight, unit)} ist groß – steigere erst die Wiederholungen.`
        : 'Schwerer geht mit deinem Equipment nicht – steigere die Wiederholungen.';
    case 'hold':
      return 'Letztes Mal war das Ziel knapp – Gewicht halten und alle Sätze schaffen.';
    case 'swap':
      return `${formatWeight(s.lastWeight, unit)} vom letzten Mal sind nicht in „Meine Gewichte“ – so ist es etwa gleich anstrengend.`;
    case 'e1rm':
      return 'Berechnet aus deinem geschätzten 1RM.';
  }
}

type Props = {
  oneRepMax: OneRepMax | null;
  rule: WeightRule;
  unit: Unit;
  suggestion?: Suggestion | null;
  /** Gewicht × Wdh. in die offenen Sätze übernehmen. */
  onFill?: (v: { weight: number; reps: number }) => void;
  /** 1RM-Test als Sätze übernehmen. */
  onTest?: (plan: ReturnType<typeof oneRepMaxTest>) => void;
};

/** 1RM, Gewichtsempfehlungen je Wiederholungsbereich und Ablauf für einen Maximalversuch. */
export function OneRepMaxPanel({ oneRepMax, rule, unit, suggestion, onFill, onTest }: Props) {
  const c = useColors();
  const [tab, setTab] = useState<'table' | 'test'>('table');
  const [weight, setWeight] = useState('');
  const [reps, setReps] = useState('');
  const w = parseDecimal(weight);
  const manual = w !== null ? estimate1RM(fromDisplayWeight(w, unit), parseInt(reps, 10) || null) : null;
  const value = manual ?? oneRepMax?.value ?? null;

  return (
    <View style={{ gap: spacing.md }}>
      {suggestion && (
        <View style={{ backgroundColor: c.accentMuted, borderRadius: radius.md, padding: spacing.lg, gap: spacing.sm }}>
          <AppText variant="label" accent>
            Vorschlag für heute
          </AppText>
          <AppText variant="title">
            {formatWeight(suggestion.weight, unit)} × {suggestion.reps}
          </AppText>
          <AppText variant="caption" muted>
            {suggestionReason(suggestion, unit)}
          </AppText>
          {onFill && <Button title="In offene Sätze übernehmen" small onPress={() => onFill({ weight: suggestion.weight, reps: suggestion.reps })} />}
        </View>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <AppText variant="title">{value !== null ? `≈ ${formatWeight(value, unit)}` : '–'}</AppText>
        <AppText muted>1RM geschätzt</AppText>
      </View>
      <AppText variant="caption" muted>
        {manual !== null
          ? 'Berechnet aus deiner Eingabe unten.'
          : oneRepMax
            ? `Aus ${formatWeight(oneRepMax.weight, unit)} × ${oneRepMax.reps} am ${new Date(oneRepMax.date).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })}${
                oneRepMax.recent ? '' : ' – länger her, starte lieber leichter'
              }.`
            : 'Noch kein Satz mit Gewicht und 1–12 Wdh. gespeichert. Gib unten einen Satz ein, den du sicher schaffst.'}
      </AppText>

      <View style={{ flexDirection: 'row', gap: spacing.sm }}>
        <View style={{ flex: 1 }}>
          <TextField label={`Rechner: Gewicht (${unit})`} keyboardType="decimal-pad" value={weight} onChangeText={setWeight} placeholder="z. B. 60" />
        </View>
        <View style={{ flex: 1 }}>
          <TextField label="Wdh. (1–12)" keyboardType="number-pad" value={reps} onChangeText={setReps} placeholder="z. B. 8" />
        </View>
      </View>

      {value !== null && (
        <>
          <Segmented
            options={[
              { value: 'table', label: 'Empfehlungen' },
              { value: 'test', label: '1RM testen' },
            ]}
            value={tab}
            onChange={setTab}
          />
          {tab === 'table' ? (
            <>
              {ZONES.map((z) => (
                <View key={z.title} style={{ gap: spacing.xs }}>
                  <AppText variant="label" muted>
                    {z.title}
                  </AppText>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                    {z.reps.map((r) => {
                      const kg = recommendWeight(value, r, rule, r === 1 ? 0 : 1);
                      return (
                        <Pressable
                          key={r}
                          disabled={!onFill}
                          accessibilityRole={onFill ? 'button' : undefined}
                          accessibilityLabel={`${r} Wiederholungen mit ${formatWeight(kg, unit)}${onFill ? ' übernehmen' : ''}`}
                          onPress={() => onFill?.({ weight: kg, reps: r })}
                          style={({ pressed }) => ({
                            flexBasis: '22%',
                            flexGrow: 1,
                            alignItems: 'center',
                            backgroundColor: c.surfaceAlt,
                            borderRadius: radius.md,
                            paddingVertical: spacing.sm,
                            opacity: pressed ? 0.6 : 1,
                          })}>
                          <AppText variant="caption" muted>
                            {r} Wdh.
                          </AppText>
                          <AppText style={{ fontWeight: '800' }}>{formatWeight(kg, unit)}</AppText>
                          <AppText variant="caption" muted>
                            {Math.round(percentOf1RM(r) * 100)} %
                          </AppText>
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              ))}
              <AppText variant="caption" muted>
                Empfehlungen lassen etwa 1 Wdh. im Tank und nutzen nur Gewichte, die du hast.{onFill ? ' Antippen übernimmt sie in die offenen Sätze.' : ''}
              </AppText>
            </>
          ) : (
            <OneRepMaxTest value={value} rule={rule} unit={unit} onTest={onTest} />
          )}
        </>
      )}
    </View>
  );
}

function OneRepMaxTest({ value, rule, unit, onTest }: { value: number; rule: WeightRule; unit: Unit; onTest?: Props['onTest'] }) {
  const c = useColors();
  const plan = oneRepMaxTest(value, rule);
  return (
    <View style={{ gap: spacing.sm }}>
      {plan.map((s, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: s.attempt ? c.accentMuted : c.surfaceAlt, borderRadius: radius.md, padding: spacing.md }}>
          <AppText style={{ width: 92 }} variant="caption" muted={!s.attempt} accent={s.attempt}>
            {s.attempt ? 'Versuch' : 'Aufwärmen'}
          </AppText>
          <AppText style={{ fontWeight: '800', flex: 1 }}>
            {formatWeight(s.weight, unit)} × {s.reps}
          </AppText>
          <AppText variant="caption" muted>
            {s.attempt ? '3–5 min Pause' : '1–2 min Pause'}
          </AppText>
        </View>
      ))}
      <AppText variant="caption" muted>
        Nur ausgeruht, mit sauberer Technik und Sicherung (Partner oder Ablagen) testen. Bei Schmerzen abbrechen.
      </AppText>
      {onTest && <Button title="Als Sätze übernehmen" icon="flag-checkered" onPress={() => onTest(plan)} />}
    </View>
  );
}

export function OneRepMaxSheet({ visible, onClose, title, ...panel }: Props & { visible: boolean; onClose: () => void; title: string }) {
  return (
    <Sheet visible={visible} onClose={onClose} title={title}>
      <OneRepMaxPanel {...panel} />
    </Sheet>
  );
}
