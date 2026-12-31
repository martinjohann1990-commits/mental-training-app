import { useState } from 'react';
import { Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { COOLDOWNS, FINISHERS, libraryBlock, WARMUPS } from '@/data/library';
import type { HistoryData } from '@/db/repo/history';
import type { BlockPosition } from '@/domain/draft-ops';
import type { DraftExercise } from '@/domain/workout';
import { useLibrary } from '@/hooks/use-library';
import { spacing } from '@/theme/colors';
import { useColors } from '@/theme/use-theme';

import { BLOCK_ICONS } from '../icons';
import { LibraryList, LibraryPreview } from '../library';
import { AppText, Button, Icon, Segmented } from '../ui';

const KINDS = { warmup: WARMUPS, finisher: FINISHERS, cooldown: COOLDOWNS } as const;

/** Warm-up, Finisher oder Cool-down aussuchen und an passender Stelle einsetzen – auch mitten im Workout. */
export function InsertBlockModal({
  started,
  empty,
  history,
  onClose,
  onInsert,
}: {
  /** Schon Sätze abgehakt? Dann ist „Jetzt“ die sinnvolle Stelle. */
  started: boolean;
  empty: boolean;
  history: HistoryData | null;
  onClose: () => void;
  onInsert: (exercises: DraftExercise[], position: BlockPosition, name: string) => void;
}) {
  const c = useColors();
  const library = useLibrary(history);
  const [kind, setKind] = useState<keyof typeof KINDS>(started ? 'finisher' : 'warmup');
  const [picked, setPicked] = useState<string | null>(null);
  const [position, setPosition] = useState<BlockPosition | null>(null);
  const block = picked ? libraryBlock(picked) : undefined;
  const suggested: BlockPosition = kind !== 'warmup' ? 'end' : started ? 'next' : 'start';

  return (
    <Modal visible animationType="slide" onRequestClose={() => (block ? setPicked(null) : onClose())}>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.background }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', padding: spacing.lg, gap: spacing.md }}>
          {block && (
            <Pressable accessibilityRole="button" accessibilityLabel="Zurück zur Auswahl" hitSlop={10} onPress={() => setPicked(null)}>
              <Icon name="arrow-left" />
            </Pressable>
          )}
          <AppText variant="heading" style={{ flex: 1 }} numberOfLines={1}>
            {block?.name ?? 'Baustein einfügen'}
          </AppText>
          <Pressable accessibilityRole="button" accessibilityLabel="Bausteine schließen" hitSlop={10} onPress={onClose} style={{ padding: spacing.sm }}>
            <Icon name="close" />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: spacing.lg, paddingBottom: 48, gap: spacing.md }}>
          {block ? (
            <>
              <AppText muted>{block.description}</AppText>
              <LibraryPreview parts={[block]} library={library} />
            </>
          ) : (
            <>
              <Segmented
                options={[
                  { value: 'warmup', label: 'Warm-up' },
                  { value: 'finisher', label: 'Finisher' },
                  { value: 'cooldown', label: 'Cool-down' },
                ]}
                value={kind}
                onChange={setKind}
              />
              <LibraryList
                key={kind}
                showLevel={kind === 'finisher'}
                library={library}
                items={KINDS[kind].map((b) => ({ ...b, parts: [b], icon: BLOCK_ICONS[b.kind] }))}
                onOpen={(id) => {
                  setPicked(id);
                  setPosition(null);
                }}
              />
            </>
          )}
        </ScrollView>
        {block && (
          <View style={{ padding: spacing.lg, gap: spacing.md }}>
            {!empty && (
              <Segmented
                options={[
                  { value: 'start', label: 'Anfang' },
                  ...(started ? [{ value: 'next' as const, label: 'Jetzt' }] : []),
                  { value: 'end', label: 'Ende' },
                ]}
                value={position ?? suggested}
                onChange={setPosition}
              />
            )}
            <Button title="Einfügen" icon="plus" onPress={() => onInsert(library.build([block]), position ?? suggested, block.name)} />
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}
