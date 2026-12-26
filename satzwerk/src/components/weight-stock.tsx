import { useState } from 'react';
import { View } from 'react-native';

import { parseWeightList } from '@/db/repo/custom-equipment';
import { KETTLEBELL_STEPS } from '@/domain/catalog';
import { dumbbellWeights, type EquipmentConfig, normalizeWeights, weightRange } from '@/domain/equipment';
import { formatDecimal, parseDecimal } from '@/lib/number';
import { spacing } from '@/theme/colors';

import { AppText, Button, Card, Chip, ChipRow, TextField } from './ui';

function toggle(list: number[], w: number) {
  return normalizeWeights(list.includes(w) ? list.filter((x) => x !== w) : [...list, w]);
}

/** Antippbare Gewichte plus Eingabe für eigene Stufen („18“ oder „5 7,5 10“). */
function WeightChips({ candidates, owned, onChange, addLabel }: { candidates: number[]; owned: number[]; onChange: (w: number[]) => void; addLabel: string }) {
  const [text, setText] = useState('');
  const add = () => {
    const extra = parseWeightList(text);
    if (extra.length) onChange(normalizeWeights([...owned, ...extra]));
    setText('');
  };
  return (
    <>
      <ChipRow>
        {normalizeWeights([...candidates, ...owned]).map((w) => (
          <Chip key={w} label={`${formatDecimal(w)} kg`} selected={owned.includes(w)} onPress={() => onChange(toggle(owned, w))} />
        ))}
      </ChipRow>
      <View style={{ flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}>
          <TextField label={addLabel} value={text} onChangeText={setText} onSubmitEditing={add} placeholder="z. B. 18 oder 5 7,5 10" keyboardType="numbers-and-punctuation" />
        </View>
        <Button title="Hinzufügen" variant="secondary" disabled={!parseWeightList(text).length} onPress={add} />
      </View>
    </>
  );
}

const countText = (n: number) => (n === 0 ? 'Noch keine ausgewählt' : `${n} ${n === 1 ? 'Gewicht' : 'Gewichte'} vorhanden`);

export function KettlebellStock({ weights, onChange }: { weights: number[]; onChange: (w: number[]) => void }) {
  return (
    <Card>
      <AppText variant="caption" muted>
        {countText(weights.length)} – tippe an, was du hast.
      </AppText>
      <WeightChips candidates={[...KETTLEBELL_STEPS]} owned={weights} onChange={onChange} addLabel="Andere Kettlebell (kg)" />
    </Card>
  );
}

export function DumbbellStock({ value, onChange }: { value: EquipmentConfig['dumbbells']; onChange: (d: EquipmentConfig['dumbbells']) => void }) {
  const owned = dumbbellWeights(value);
  const [grid, setGrid] = useState<{ min: string; max: string; step: string } | null>(null);
  const parsed = grid && { min: parseDecimal(grid.min), max: parseDecimal(grid.max), step: parseDecimal(grid.step) };
  const range = parsed && parsed.min !== null && parsed.max !== null && parsed.step ? normalizeWeights(weightRange({ min: parsed.min, max: parsed.max, step: parsed.step })) : [];

  return (
    <Card>
      <AppText variant="caption" muted>
        {countText(owned.length)} – tippe an, was du hast (Gewicht pro Hantel).
      </AppText>
      <WeightChips
        candidates={weightRange(value)}
        owned={owned}
        onChange={(weights) => onChange({ ...value, weights })}
        addLabel="Andere Kurzhantel (kg)"
      />
      {grid ? (
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            {(['min', 'max', 'step'] as const).map((k) => (
              <View key={k} style={{ flex: 1 }}>
                <TextField label={{ min: 'Von', max: 'Bis', step: 'Schritt' }[k]} value={grid[k]} keyboardType="decimal-pad" onChangeText={(t) => setGrid({ ...grid, [k]: t })} />
              </View>
            ))}
          </View>
          <Button
            title={range.length ? `${range.length} Gewichte übernehmen` : 'Bereich prüfen'}
            small
            disabled={range.length === 0}
            onPress={() => {
              onChange({ min: parsed!.min!, max: parsed!.max!, step: parsed!.step!, weights: range });
              setGrid(null);
            }}
          />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Button
            title="Reihe erzeugen"
            icon="format-list-numbered"
            variant="ghost"
            small
            onPress={() => setGrid({ min: formatDecimal(value.min), max: formatDecimal(value.max), step: formatDecimal(value.step) })}
          />
          {owned.length > 0 && <Button title="Alle abwählen" variant="ghost" small onPress={() => onChange({ ...value, weights: [] })} />}
        </View>
      )}
    </Card>
  );
}
