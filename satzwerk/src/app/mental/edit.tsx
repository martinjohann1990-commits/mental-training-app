import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { FormScrollView, KeyboardScreen } from '@/components/form-scroll';
import { AppText, Button, Card, Chip, ChipRow, EmptyState, TextField, ToggleRow } from '@/components/ui';
import { allWoopsQuery, saveWoop } from '@/db/repo/woops';
import type { WoopRow } from '@/db/schema';
import { MAX_TEXT, OBSTACLES, planSentence, validateStep, WOOP_STEPS, type WoopInput, type WoopStep } from '@/domain/woop';
import { useGoals } from '@/hooks/use-goals';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const INFO: Record<WoopStep, { title: string; question: string; imagine: string; placeholder: string }> = {
  wish: {
    title: 'Wunsch',
    question: 'Was möchtest du in den nächsten 4 Wochen schaffen?',
    imagine: 'Wähl etwas, das dich fordert, aber machbar ist.',
    placeholder: 'z. B. 3× pro Woche trainieren',
  },
  outcome: {
    title: 'Ergebnis',
    question: 'Was wäre das Schönste daran, wenn es klappt?',
    imagine: 'Schließ kurz die Augen und stell es dir so lebendig wie möglich vor. Schreib es danach auf.',
    placeholder: 'z. B. Ich fühle mich stark und schlafe besser',
  },
  obstacle: {
    title: 'Hindernis',
    question: 'Was in dir hält dich davon ab?',
    imagine: 'Gemeint ist etwas Eigenes: ein Gefühl, ein Gedanke oder eine Gewohnheit. Stell dir den Moment genau vor.',
    placeholder: 'z. B. Nach der Arbeit will ich nur aufs Sofa',
  },
  plan: {
    title: 'Plan',
    question: 'Was tust du, wenn das Hindernis auftaucht?',
    imagine: 'Eine einzige, konkrete Handlung, die du sofort tun kannst.',
    placeholder: '',
  },
};

export default function WoopEditScreen() {
  const { id, wish } = useLocalSearchParams<{ id?: string; wish?: string }>();
  const { data, updatedAt } = useLiveQuery(allWoopsQuery());
  const existing = id ? data.find((w) => w.id === id) : undefined;
  if (id && !existing) return updatedAt ? <EmptyState icon="alert-circle-outline" title="Nicht gefunden" /> : null;
  return <WoopForm key={id ?? 'new'} existing={existing ?? null} wish={wish ?? ''} />;
}

function WoopForm({ existing, wish }: { existing: WoopRow | null; wish: string }) {
  const c = useColors();
  const { goals } = useGoals();
  const [w, setW] = useState<WoopInput>(() => ({
    wish: existing?.wish ?? wish,
    outcome: existing?.outcome ?? '',
    obstacle: existing?.obstacle ?? '',
    whenText: existing?.whenText ?? '',
    thenText: existing?.thenText ?? '',
    reminderTime: existing?.reminderTime ?? null,
  }));
  const [index, setIndex] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const step = WOOP_STEPS[index];
  const info = INFO[step];
  const last = index === WOOP_STEPS.length - 1;
  const set = (patch: Partial<WoopInput>) => {
    setError(null);
    setW((x) => ({ ...x, ...patch }));
  };
  const openGoals = goals.filter((g) => !g.evaluation.reached);

  async function next() {
    const msg = validateStep(step, w);
    setError(msg);
    if (msg) return;
    if (!last) {
      setIndex(index + 1);
      return;
    }
    setSaving(true);
    const saved = await saveWoop(existing?.id ?? null, w);
    if (existing) router.back();
    else router.replace({ pathname: '/mental/[id]', params: { id: saved } });
  }

  return (
    <KeyboardScreen>
      <Stack.Screen options={{ title: existing ? 'WOOP bearbeiten' : 'Neuer WOOP' }} />
      <FormScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
        <View accessible accessibilityLabel={`Schritt ${index + 1} von ${WOOP_STEPS.length}`} style={{ flexDirection: 'row', gap: 6 }}>
          {WOOP_STEPS.map((s, i) => (
            <View key={s} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= index ? c.accent : c.surfaceAlt }} />
          ))}
        </View>
        <AppText variant="label" accent>
          {index + 1}. {info.title}
        </AppText>
        <AppText variant="title">{info.question}</AppText>
        <AppText muted>{info.imagine}</AppText>

        {step !== 'plan' && (
          <TextField
            key={step}
            accessibilityLabel={info.title}
            multiline
            maxLength={MAX_TEXT}
            value={w[step]}
            onChangeText={(t) => set({ [step]: t })}
            placeholder={info.placeholder}
          />
        )}
        {step === 'wish' && openGoals.length > 0 && (
          <>
            <AppText variant="label" muted>
              Aus deinen Zielen
            </AppText>
            <ChipRow>
              {openGoals.map((g) => (
                <Chip key={g.id} label={g.title} selected={w.wish === g.title} onPress={() => set({ wish: g.title })} />
              ))}
            </ChipRow>
          </>
        )}
        {step === 'obstacle' && (
          <>
            <AppText variant="label" muted>
              Häufige Hindernisse
            </AppText>
            <ChipRow>
              {OBSTACLES.map((o) => (
                <Chip key={o.label} label={o.label} selected={w.obstacle === o.obstacle} onPress={() => set({ obstacle: o.obstacle, whenText: o.whenText, thenText: o.thenText })} />
              ))}
            </ChipRow>
          </>
        )}
        {step === 'plan' && (
          <>
            <TextField label="Wenn …" multiline maxLength={MAX_TEXT} value={w.whenText} onChangeText={(t) => set({ whenText: t })} placeholder="ich nach der Arbeit aufs Sofa will" />
            <TextField label="… dann" multiline maxLength={MAX_TEXT} value={w.thenText} onChangeText={(t) => set({ thenText: t })} placeholder="ziehe ich sofort meine Sportsachen an" />
            {w.whenText.trim() !== '' && w.thenText.trim() !== '' && (
              <Card style={{ borderColor: c.accent }}>
                <AppText style={{ fontWeight: '700' }}>{planSentence(w.whenText, w.thenText)}</AppText>
              </Card>
            )}
            <ToggleRow label="Täglich an den Plan erinnern" value={w.reminderTime !== null} onChange={(v) => set({ reminderTime: v ? '07:30' : null })} />
            {w.reminderTime !== null && (
              <TextField label="Uhrzeit (HH:MM)" value={w.reminderTime} onChangeText={(t) => set({ reminderTime: t })} keyboardType="numbers-and-punctuation" maxLength={5} />
            )}
          </>
        )}

        {error && <AppText style={{ color: c.danger }}>{error}</AppText>}
        <Button title={last ? 'Speichern' : 'Weiter'} icon={last ? 'check' : 'arrow-right'} disabled={saving} onPress={() => void next()} />
        {index > 0 && (
          <Button
            title="Zurück"
            variant="ghost"
            onPress={() => {
              setError(null);
              setIndex(index - 1);
            }}
          />
        )}
      </FormScrollView>
    </KeyboardScreen>
  );
}
