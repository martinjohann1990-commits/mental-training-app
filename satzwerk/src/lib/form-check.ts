/** Technik-Check: Video auswerten, Standbilder sichern, Ergebnis speichern. Alles bleibt auf dem Handy. */
import { requireOptionalNativeModule } from 'expo';

import { saveFormCheck } from '@/db/repo/form-checks';
import { analyzeForm } from '@/domain/form/analyze';
import { type PoseFrames, skeletonAt } from '@/domain/form/pose';
import type { Profile } from '@/domain/form/profiles';
import { type FormImage, keyMoments } from '@/domain/form/report';

import { deleteCachedFile, newPhotoTarget } from './photo-storage';

export const MAX_SECONDS = 45;
const INTERVAL_MS = 100;

type PoseModule = {
  analyzeAsync(uri: string, intervalMs: number, maxDurationMs: number): Promise<PoseFrames & { durationMs: number }>;
  saveFramesAsync(uri: string, timesMs: number[], targets: string[]): Promise<boolean[]>;
  cancel(): void;
  addListener(event: 'onProgress', listener: (e: { progress: number }) => void): { remove(): void };
};

/** Erst ab App-Version 1.3.0 vorhanden; ältere Installationen und das Web haben es nicht. */
const poseModule = () => requireOptionalNativeModule<PoseModule>('SatzwerkPose');

export const formCheckAvailable = (): boolean => poseModule() !== null;
export const cancelFormCheck = (): void => poseModule()?.cancel();

export type FormCheckOutcome = { kind: 'saved'; id: string; shortened: boolean } | { kind: 'failed'; title: string; text: string } | { kind: 'cancelled' };

export async function runFormCheck(videoUri: string, exerciseId: string, profile: Profile, onProgress: (p: number) => void): Promise<FormCheckOutcome> {
  const native = poseModule();
  if (!native) return { kind: 'failed', title: 'Neue App-Version nötig', text: 'Der Technik-Check braucht Satzwerk 1.3.0 oder neuer.' };
  const sub = native.addListener('onProgress', (e) => onProgress(e.progress));
  try {
    const frames = await native.analyzeAsync(videoUri, INTERVAL_MS, MAX_SECONDS * 1000);
    const outcome = analyzeForm(frames, profile);
    if (!outcome.ok) return { kind: 'failed', title: outcome.title, text: outcome.text };
    const id = await saveFormCheck(exerciseId, outcome.result, await captureImages(native, videoUri, frames, keyMoments(outcome.result)));
    return { kind: 'saved', id, shortened: frames.durationMs > (MAX_SECONDS + 1) * 1000 };
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_POSE_CANCELLED') return { kind: 'cancelled' };
    return { kind: 'failed', title: 'Video nicht lesbar', text: `Die Auswertung hat nicht geklappt. Versuch es mit einem neuen Video. (${e instanceof Error ? e.message : String(e)})` };
  } finally {
    sub.remove();
    deleteCachedFile(videoUri);
  }
}

/** Fehlende Standbilder sind kein Grund, das Ergebnis zu verwerfen. */
async function captureImages(native: PoseModule, uri: string, frames: PoseFrames, moments: ReturnType<typeof keyMoments>): Promise<FormImage[]> {
  const targets = moments.map(() => newPhotoTarget('fc_'));
  try {
    const saved = await native.saveFramesAsync(uri, moments.map((m) => m.atMs), targets.map((t) => t.uri));
    return moments.flatMap((m, i) =>
      saved[i] ? [{ file: targets[i].name, atMs: m.atMs, finding: m.finding, points: skeletonAt(frames, m.atMs).flatMap((p) => [p.x, p.y, p.v]), width: frames.width, height: frames.height }] : [],
    );
  } catch {
    return [];
  }
}
