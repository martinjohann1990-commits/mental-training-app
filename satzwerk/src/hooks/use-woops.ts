import { useLiveQuery } from 'drizzle-orm/expo-sqlite';
import { useMemo } from 'react';

import { allWoopLogsQuery, allWoopsQuery } from '@/db/repo/woops';
import type { WoopLogRow, WoopRow } from '@/db/schema';
import { dayKey } from '@/domain/body';

import { useToday } from './use-today';

export type WoopWithLogs = WoopRow & { logs: WoopLogRow[]; today: WoopLogRow | undefined };

export function useWoops(): { woops: WoopWithLogs[]; day: string; loaded: boolean } {
  const { data: rows, updatedAt } = useLiveQuery(allWoopsQuery());
  const { data: logs } = useLiveQuery(allWoopLogsQuery());
  const day = dayKey(useToday());
  const woops = useMemo(
    () =>
      rows.map((w) => {
        const own = logs.filter((l) => l.woopId === w.id);
        return { ...w, logs: own, today: own.find((l) => l.day === day) };
      }),
    [rows, logs, day],
  );
  return { woops, day, loaded: !!updatedAt };
}
