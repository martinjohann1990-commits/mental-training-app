import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { PoseImage } from '@/components/pose-image';
import { AppText, Button, Card, EmptyState, Icon, SectionHeader } from '@/components/ui';
import { allFormChecksQuery, deleteFormCheck } from '@/db/repo/form-checks';
import { PROFILES } from '@/domain/form/profiles';
import { repsText, summary } from '@/domain/form/report';
import { useExerciseMap } from '@/hooks/use-exercise-map';
import { confirmAction } from '@/lib/confirm';
import { goBack } from '@/lib/navigation';
import { radius, spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

export default function FormResultScreen() {
  const c = useColors();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: checks, updatedAt } = useLiveQuery(allFormChecksQuery());
  const map = useExerciseMap();
  const check = checks.find((f) => f.id === id);
  if (!updatedAt) return null;
  if (!check) return <EmptyState icon="alert-circle-outline" title="Technik-Check nicht gefunden" />;

  const r = check.result;
  const head = summary(r);
  const imageFor = (finding: string | null) => check.images.find((i) => i.finding === finding);
  const goodImage = r.findings.length === 0 ? imageFor(null) : undefined;

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Stack.Screen options={{ title: 'Technik-Check' }} />
      <View>
        <AppText variant="title">{map.get(check.exerciseId)?.name ?? PROFILES[r.profile].label}</AppText>
        <AppText muted>
          {check.createdAt.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' })} · {r.view === 'side' ? 'von der Seite' : 'von vorn'} gefilmt
        </AppText>
      </View>

      <Card style={{ borderColor: r.findings.length === 0 ? c.success : c.accent }}>
        <AppText variant="heading">{head.title}</AppText>
        <AppText>{head.text}</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {r.reps.map((rep, i) => {
            const clean = rep.issues.length === 0;
            return (
              <View
                key={i}
                accessible
                accessibilityLabel={`Wiederholung ${i + 1}: ${clean ? 'ohne Auffälligkeit' : 'mit Hinweis'}`}
                style={{ width: 34, height: 34, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: clean ? c.success : c.warning, backgroundColor: clean ? c.successMuted : 'transparent' }}>
                <AppText style={{ fontWeight: '700', color: clean ? c.success : c.warning }}>{i + 1}</AppText>
              </View>
            );
          })}
        </View>
      </Card>

      {r.findings.length > 0 && <SectionHeader>Das kannst du verbessern</SectionHeader>}
      {r.findings.map((f) => {
        const image = imageFor(f.id);
        return (
          <Card key={f.id}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
              <Icon name={f.major ? 'alert' : 'alert-circle-outline'} color={f.major ? c.danger : c.warning} />
              <AppText variant="heading" style={{ flex: 1 }}>
                {f.title}
              </AppText>
            </View>
            <AppText variant="caption" muted>
              {repsText(f, r.reps.length)}
            </AppText>
            <AppText>{f.fix}</AppText>
            {image && <PoseImage image={image} label={`Standbild: ${f.title}`} />}
          </Card>
        );
      })}

      {goodImage && (
        <Card>
          <PoseImage image={goodImage} label="Standbild einer Wiederholung" />
        </Card>
      )}

      {r.good.length > 0 && (
        <>
          <SectionHeader>Das passt</SectionHeader>
          <Card>
            {r.good.map((g) => (
              <View key={g} style={{ flexDirection: 'row', gap: spacing.sm }}>
                <Icon name="check" size={20} color={c.success} />
                <AppText style={{ flex: 1 }}>{g}</AppText>
              </View>
            ))}
          </Card>
        </>
      )}

      {r.hints.map((h) => (
        <AppText key={h} muted>
          {h}
        </AppText>
      ))}
      <AppText variant="caption" muted>
        Die App misst Gelenkwinkel aus dem Video. Ob dein unterer Rücken rund wird, kann sie nicht erkennen. Die Hinweise ersetzen keinen Trainer. Bei Schmerzen hör auf.
      </AppText>

      <Button title="Nochmal filmen" icon="video-outline" onPress={() => router.replace({ pathname: '/form/check', params: { exerciseId: check.exerciseId } })} />
      <Button
        title="Löschen"
        icon="trash-can-outline"
        variant="danger"
        onPress={() =>
          confirmAction('Technik-Check löschen?', 'Ergebnis und Standbilder werden gelöscht.', 'Löschen', () => {
            goBack('/form');
            void deleteFormCheck(check.id);
          })
        }
      />
    </ScrollView>
  );
}
