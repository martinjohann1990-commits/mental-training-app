import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { BLOCK_ICONS } from '@/components/icons';
import { LibraryList } from '@/components/library';
import { AppText, Button, Card, SectionHeader, Segmented } from '@/components/ui';
import { COOLDOWNS, FINISHERS, LIBRARY_PROGRAMS, LIBRARY_WORKOUTS, libraryWorkout, WARMUPS } from '@/data/library';
import { createFolder } from '@/db/repo/routines';
import { LEVELS, type LibraryProgram, type LibraryWorkout } from '@/domain/library';
import { useHistory } from '@/hooks/use-history';
import { useLibrary } from '@/hooks/use-library';
import { saveAsRoutine } from '@/lib/start-workout';
import { showSnack } from '@/stores/snackbar';
import { spacing } from '@/theme/colors';

type Tab = 'workouts' | 'programs' | 'blocks';

export default function LibraryScreen() {
  const library = useLibrary(useHistory());
  const [tab, setTab] = useState<Tab>('workouts');
  const [saving, setSaving] = useState<string | null>(null);
  const open = (id: string) => router.push({ pathname: '/library/[id]', params: { id } });

  async function saveProgram(p: LibraryProgram) {
    setSaving(p.id);
    try {
      const folderId = await createFolder(p.name);
      for (const w of p.workouts.map(libraryWorkout).filter((x): x is LibraryWorkout => !!x)) {
        await saveAsRoutine(w.name, w.description, library.build(library.partsOf(w)), folderId);
      }
      showSnack(`„${p.name}“ liegt jetzt als Ordner bei deinen Routinen`, { label: 'Ansehen', onPress: () => router.dismissTo('/') });
    } finally {
      setSaving(null);
    }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.md, paddingBottom: 48 }}>
      <Segmented
        options={[
          { value: 'workouts', label: 'Workouts' },
          { value: 'programs', label: 'Pläne' },
          { value: 'blocks', label: 'Bausteine' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'workouts' && (
        <LibraryList
          library={library}
          items={LIBRARY_WORKOUTS.map((w) => {
            const parts = library.partsOf(w);
            const gear = library.equipmentOf(parts);
            return { ...w, parts, icon: gear.includes('kettlebell') ? 'kettlebell' : gear.includes('rower') ? 'rowing' : gear.includes('barbell') ? 'weight-lifter' : gear.includes('dumbbell') ? 'dumbbell' : w.id.startsWith('run_') ? 'run' : 'human-handsup' } as const;
          })}
          onOpen={open}
        />
      )}
      {tab === 'programs' && (
        <>
          <AppText muted>Ein Plan legt seine Workouts als Ordner mit Routinen an. Die Startseite schlägt sie dir dann reihum vor.</AppText>
          {LIBRARY_PROGRAMS.map((p) => (
            <Card key={p.id}>
              <AppText variant="heading">{p.name}</AppText>
              <AppText variant="caption" muted>
                {LEVELS[p.level]} · {p.description}
              </AppText>
              {p.workouts.map((id) => (
                <Button key={id} title={libraryWorkout(id)?.name ?? id} icon="chevron-right" variant="ghost" small style={{ justifyContent: 'flex-start' }} onPress={() => open(id)} />
              ))}
              <Button title={saving === p.id ? 'Wird angelegt …' : 'Plan übernehmen'} icon="folder-plus-outline" small disabled={saving !== null} onPress={() => void saveProgram(p)} />
            </Card>
          ))}
        </>
      )}
      {tab === 'blocks' && (
        <>
          <AppText muted>Im Workout und in jeder Routine über „Warm-up oder Finisher einfügen“ – oder hier einzeln starten.</AppText>
          {(
            [
              ['Warm-ups', WARMUPS],
              ['Finisher', FINISHERS],
              ['Cool-downs', COOLDOWNS],
            ] as const
          ).map(([title, blocks]) => (
            <View key={title}>
              <SectionHeader>{title}</SectionHeader>
              <LibraryList library={library} showLevel={false} items={blocks.map((b) => ({ ...b, parts: [b], icon: BLOCK_ICONS[b.kind] }))} onOpen={open} />
            </View>
          ))}
        </>
      )}
    </ScrollView>
  );
}
