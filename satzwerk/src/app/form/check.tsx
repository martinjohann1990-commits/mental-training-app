import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { FormCheckList } from '@/components/form-check-list';
import { ProgressBar } from '@/components/habits-goals';
import { AppText, Button, Card, Chip, ChipRow, EmptyState, Icon, SectionHeader } from '@/components/ui';
import { allFormChecksQuery } from '@/db/repo/form-checks';
import { profileFor, type ProfileKey, PROFILES } from '@/domain/form/profiles';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { useKeepScreenOn } from '@/hooks/use-keep-screen-on';
import { cancelFormCheck, formCheckAvailable, MAX_SECONDS, runFormCheck } from '@/lib/form-check';
import { pickVideo, type PickSource } from '@/lib/pick-photo';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

const TIPS = [
  'Lehn das Handy an, etwa 2–3 m entfernt.',
  'Dein ganzer Körper bleibt die ganze Zeit im Bild.',
  'Gutes Licht, enge Kleidung, sonst niemand im Bild.',
  `3–8 Wiederholungen, höchstens ${MAX_SECONDS} Sekunden.`,
];

export default function FormCheckScreen() {
  const c = useColors();
  const { exerciseId } = useLocalSearchParams<{ exerciseId: string }>();
  const ex = useExerciseMap().get(exerciseId);
  const { data: checks } = useLiveQuery(allFormChecksQuery());
  const [chosen, setChosen] = useState<ProfileKey | undefined>();
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState<{ title: string; text: string } | null>(null);
  const [available] = useState(formCheckAvailable);
  const mounted = useRef(true);
  useKeepScreenOn(progress !== null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelFormCheck();
    };
  }, []);

  if (!ex) return null;
  const profile = profileFor(ex.id, chosen);
  const fixed = profileFor(ex.id) !== null;
  const mine = checks.filter((f) => f.exerciseId === ex.id);

  async function start(source: PickSource) {
    if (!profile) return;
    setError(null);
    const uri = await pickVideo(source, MAX_SECONDS);
    if (!uri || !mounted.current) return;
    setProgress(0);
    const r = await runFormCheck(uri, ex!.id, profile, (p) => mounted.current && setProgress(p));
    if (!mounted.current) return;
    setProgress(null);
    if (r.kind === 'failed') setError(r);
    if (r.kind === 'saved') {
      if (r.shortened) showSnack(`Nur die ersten ${MAX_SECONDS} Sekunden wurden ausgewertet`);
      router.replace({ pathname: '/form/[id]', params: { id: r.id } });
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Technik-Check' }} />
      <AppText variant="title">{ex.name}</AppText>

      {!available ? (
        <EmptyState icon="cellphone-arrow-down" title="Neue App-Version nötig" text="Der Technik-Check braucht Satzwerk 1.3.0 oder neuer. Installiere dafür die neue APK." />
      ) : !fixed && !ex.isCustom ? (
        <EmptyState icon="video-off-outline" title="Für diese Übung noch nicht möglich" text="Der Technik-Check kennt bisher Kniebeugen, Ausfallschritte, Kreuzheben, Hüftbeugen, Swings, Überkopfdrücken, Liegestütze, Rudern, Curls, Klimmzüge und Hip Thrusts." />
      ) : progress !== null ? (
        <Card style={{ gap: spacing.md, alignItems: 'stretch' }}>
          <View style={{ alignItems: 'center', gap: spacing.sm }}>
            <Icon name="human-male-board" size={48} color={c.accent} />
            <AppText variant="heading">Video wird ausgewertet …</AppText>
          </View>
          <ProgressBar value={progress} done={false} />
          <AppText muted style={{ textAlign: 'center' }}>
            Lass die App dabei offen.
          </AppText>
          <Button title="Abbrechen" variant="secondary" onPress={cancelFormCheck} />
        </Card>
      ) : (
        <>
          {!fixed && (
            <>
              <AppText>Welcher Bewegung ähnelt deine Übung?</AppText>
              <ChipRow>
                {Object.values(PROFILES).map((p) => (
                  <Chip key={p.key} label={p.label} selected={chosen === p.key} onPress={() => setChosen(p.key)} />
                ))}
              </ChipRow>
            </>
          )}
          {error && (
            <Card style={{ borderColor: c.warning }}>
              <AppText style={{ fontWeight: '700' }}>{error.title}</AppText>
              <AppText muted>{error.text}</AppText>
            </Card>
          )}
          {profile && (
            <Card>
              <View style={{ flexDirection: 'row', gap: spacing.md }}>
                <Icon name="cellphone" color={c.accent} />
                <AppText style={{ flex: 1, fontWeight: '700' }}>{profile.camera}</AppText>
              </View>
              {TIPS.map((t) => (
                <AppText key={t} muted>
                  • {t}
                </AppText>
              ))}
            </Card>
          )}
          <Button title="Jetzt filmen" icon="video-outline" disabled={!profile} onPress={() => void start('camera')} />
          <Button title="Video aus Galerie" icon="image-outline" variant="secondary" disabled={!profile} onPress={() => void start('library')} />
          <AppText variant="caption" muted>
            Die Auswertung läuft nur auf deinem Handy. Gespeichert werden das Ergebnis und einzelne Standbilder, nicht das Video.
          </AppText>
        </>
      )}

      {mine.length > 0 && progress === null && (
        <>
          <SectionHeader>Bisherige Checks</SectionHeader>
          <FormCheckList checks={mine} />
        </>
      )}
    </ScrollView>
  );
}
