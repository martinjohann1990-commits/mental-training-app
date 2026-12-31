import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';

import { BLOCK_KINDS } from '@/domain/block';
import type { EquipmentRef } from '@/domain/catalog';
import { describeAmount, EMPTY_LIBRARY_FILTER, isBlockPart, type Level, LEVELS, type LibraryFilter, type LibraryPart, matchesLibraryFilter } from '@/domain/library';
import { formatDuration } from '@/domain/units';
import { useActiveEquipment } from '@/hooks/use-equipment';
import type { useLibrary } from '@/hooks/use-library';
import { spacing } from '@/theme/colors';

import { BLOCK_ICONS } from './icons';
import { AppText, Button, Card, Chip, Divider, Icon, type IconName, ListRow } from './ui';

type Library = ReturnType<typeof useLibrary>;
type Item = { id: string; name: string; minutes: number; level: Level; description: string; parts: readonly LibraryPart[]; icon: IconName };

const GEAR: { ref: EquipmentRef; label: string }[] = [
  { ref: 'kettlebell', label: 'Kettlebell' },
  { ref: 'rower', label: 'Rudern' },
  { ref: 'bodyweight', label: 'Ohne Geräte' },
  { ref: 'dumbbell', label: 'Kurzhantel' },
  { ref: 'barbell', label: 'Langhantel' },
];

/** Gefilterte Liste fertiger Blöcke oder Workouts. */
export function LibraryList({ items, library, onOpen, showLevel = true }: { items: Item[]; library: Library; onOpen: (id: string) => void; showLevel?: boolean }) {
  const [filter, setFilter] = useState<LibraryFilter>(EMPTY_LIBRARY_FILTER);
  const config = useActiveEquipment()?.config ?? null;
  const patch = (p: Partial<LibraryFilter>) => setFilter({ ...filter, ...p });
  const gears = useMemo(() => {
    const used = items.map((i) => library.equipmentOf(i.parts));
    return GEAR.filter((g) => used.some((e) => (g.ref === 'bodyweight' ? e.length === 0 : e.includes(g.ref))));
  }, [items, library]);
  const durations = [10, 30, 45].filter((m) => items.some((i) => i.minutes <= m) && items.some((i) => i.minutes > m));
  const shown = items.filter((i) => matchesLibraryFilter(i, library.equipmentOf(i.parts), filter, config));
  const hidden = filter.onlyAvailable ? items.filter((i) => matchesLibraryFilter(i, library.equipmentOf(i.parts), { ...filter, onlyAvailable: false }, config)).length - shown.length : 0;

  return (
    <View style={{ gap: spacing.md }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }} style={{ flexGrow: 0 }}>
        <Chip label="Mein Equipment" icon="check-decagram-outline" selected={filter.onlyAvailable} onPress={() => patch({ onlyAvailable: !filter.onlyAvailable })} />
        {gears.map((g) => (
          <Chip key={g.ref} label={g.label} selected={filter.gear === g.ref} onPress={() => patch({ gear: filter.gear === g.ref ? null : g.ref })} />
        ))}
        {durations.map((m) => (
          <Chip key={m} label={`bis ${m} min`} selected={filter.maxMinutes === m} onPress={() => patch({ maxMinutes: filter.maxMinutes === m ? null : m })} />
        ))}
        {showLevel &&
          ([1, 2, 3] as const).map((l) => <Chip key={l} label={LEVELS[l]} selected={filter.level === l} onPress={() => patch({ level: filter.level === l ? null : l })} />)}
      </ScrollView>
      {shown.length > 0 && (
        <Card style={{ paddingVertical: spacing.xs }}>
          {shown.map((i, n) => (
            <View key={i.id}>
              {n > 0 && <Divider />}
              <ListRow icon={i.icon} title={i.name} subtitle={`ca. ${i.minutes} min · ${LEVELS[i.level]} · ${i.description}`} onPress={() => onOpen(i.id)} />
            </View>
          ))}
        </Card>
      )}
      {shown.length === 0 && <AppText muted>Nichts gefunden. Nimm einen Filter heraus.</AppText>}
      {hidden > 0 && (
        <Button title={`${hidden} weitere mit anderem Equipment anzeigen`} variant="ghost" small onPress={() => patch({ onlyAvailable: false })} />
      )}
    </View>
  );
}

function timerText(p: LibraryPart): string {
  if (!isBlockPart(p)) return `${p.sets} ${p.sets === 1 ? 'Satz' : 'Sätze'}${p.entries.length > 1 ? ' im Supersatz' : ''}${p.rest ? ` · Pause ${formatDuration(p.rest)}` : ''}`;
  const rounds = p.rounds === 1 ? '1 Runde' : `${p.rounds} Runden`;
  switch (p.timer?.mode) {
    case 'interval':
      return `${rounds} · ${p.timer.work} s Arbeit / ${p.timer.rest} s Pause`;
    case 'emom':
      return `EMOM ${p.timer.minutes} min: jede Minute ${p.entries.length > 1 ? 'die nächste Übung' : 'ein Satz'}`;
    case 'amrap':
      return `AMRAP: so viele Runden wie möglich in ${p.timer.minutes} min`;
    case 'fortime':
      return `${rounds} auf Zeit`;
    default:
      return rounds;
  }
}

/** Inhalt eines Blocks oder Workouts, Teil für Teil. */
export function LibraryPreview({ parts, library }: { parts: readonly LibraryPart[]; library: Library }) {
  return (
    <View style={{ gap: spacing.md }}>
      {parts.map((p, i) => (
        <Card key={i}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
            {isBlockPart(p) && <Icon name={BLOCK_ICONS[p.kind]} size={18} />}
            <AppText variant="label" muted style={{ flex: 1 }}>
              {isBlockPart(p) ? `${p.kind === 'main' ? '' : `${BLOCK_KINDS[p.kind]}: `}${p.name}` : timerText(p)}
            </AppText>
          </View>
          {isBlockPart(p) && (
            <AppText variant="caption" muted>
              {timerText(p)}
            </AppText>
          )}
          {p.entries.map((e, n) => (
            <View key={n} style={{ paddingVertical: 3 }}>
              <AppText style={{ fontWeight: '600' }}>{library.nameOf(e[0])}</AppText>
              <AppText variant="caption" muted>
                {[
                  !isBlockPart(p) && p.ramp ? p.ramp.map((r) => (typeof r === 'number' ? String(r) : r.replace('m', ' m'))).join(' – ') : describeAmount(e, library.loggingOf(e[0]), isBlockPart(p) ? p.timer : null),
                  e[2],
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </AppText>
            </View>
          ))}
        </Card>
      ))}
    </View>
  );
}
