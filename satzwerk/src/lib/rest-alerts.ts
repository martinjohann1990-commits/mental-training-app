import * as Haptics from 'expo-haptics';
import * as Notifications from 'expo-notifications';
import { AppState, Platform, Vibration } from 'react-native';

import { playSound } from './sounds';

const CHANNEL_ID = 'rest-timer';
let initialised = false;
let permissionAsked = false;
/**
 * Feste Kennungen im Wechsel. Android nutzt sie als Tag, und die Uhr-App blendet genau diese Tags aus,
 * weil sie das Pausenende selbst meldet (wear/…/RestAlarm.kt). Mehrere, damit das Abbrechen der alten die neue nicht trifft.
 */
const REST_IDS = ['satzwerk-rest-0', 'satzwerk-rest-1', 'satzwerk-rest-2', 'satzwerk-rest-3'];
let restCounter = 0;

/** Einmalig: Anzeige-Verhalten und Android-Kanal für den Pausentimer. */
export async function initRestAlerts(): Promise<void> {
  if (initialised || Platform.OS === 'web') return;
  initialised = true;
  Notifications.setNotificationHandler({
    handleNotification: async (n) => {
      // Pausen-Ende im Vordergrund: Die App piept selbst → Benachrichtigung stumm (kein Doppel-Ton).
      const silent = n.request.content.data?.kind === 'rest' && AppState.currentState === 'active';
      return { shouldShowBanner: !silent, shouldShowList: !silent, shouldPlaySound: !silent, shouldSetBadge: false };
    },
  });
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Pausentimer',
      // Re-Export über `export *` – der Import-Linter erkennt ihn nicht, TypeScript schon.
      // eslint-disable-next-line import/namespace
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 400, 200, 400],
      sound: 'default',
    });
  }
}

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (permissionAsked && !current.canAskAgain) return false;
  permissionAsked = true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

async function scheduleAlarm(identifier: string, seconds: number, title: string, body: string): Promise<string | null> {
  if (Platform.OS === 'web' || seconds < 1) return null;
  try {
    await initRestAlerts();
    if (!(await ensurePermission())) return null;
    return await Notifications.scheduleNotificationAsync({
      identifier,
      content: {
        title,
        body,
        sound: 'default',
        priority: Notifications.AndroidNotificationPriority.HIGH,
        data: { kind: 'rest' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: Date.now() + Math.round(seconds * 1000),
        channelId: CHANNEL_ID,
        // Wie ein Wecker: sekundengenau auch bei gesperrtem Handy und aktivem Akkusparen.
        // Braucht USE_EXACT_ALARM bzw. SCHEDULE_EXACT_ALARM (app.json).
        delivery: 'alarmClock',
      },
    });
  } catch {
    return null;
  }
}

/** Plant die „Pause vorbei“-Benachrichtigung. Liefert die ID zum Abbrechen (oder null). */
export const scheduleRestEnd = (seconds: number, nextExerciseName?: string) =>
  scheduleAlarm(REST_IDS[restCounter++ % REST_IDS.length], seconds, 'Pause vorbei 💪', nextExerciseName ? `Weiter mit: ${nextExerciseName}` : 'Weiter geht’s mit dem nächsten Satz.');

/** Vorgabezeit eines Satzes erreicht. Eigene Kennungen: Die Uhr blendet nur Pausen-Meldungen aus. */
export const scheduleSetEnd = (seconds: number) => scheduleAlarm(`satzwerk-set-${restCounter++ % 4}`, seconds, 'Zeit geschafft ⏱', 'Die Vorgabe für diesen Satz ist erreicht.');

export async function cancelRestEnd(id: string | null | undefined): Promise<void> {
  if (!id || Platform.OS === 'web') return;
  try {
    await Notifications.cancelScheduledNotificationAsync(id);
  } catch {
    // ignorieren – Benachrichtigung war evtl. schon zugestellt
  }
}

/** Kurzes Antippen-Feedback (ohne Ton), z. B. beim Abhaken oder Verschieben. */
export function tapFeedback(): void {
  if (Platform.OS !== 'web') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
}

/** Kräftigeres Feedback bei einem neuen Rekord (ohne Ton). */
export function celebrate(): void {
  if (Platform.OS !== 'web') void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

/** Haptisches Feedback im Vordergrund (Pause vorbei / Phasenwechsel im Intervall). */
export function buzz(kind: 'end' | 'tick' | 'phase' = 'end'): void {
  playSound(kind === 'tick' ? 'tick' : 'end');
  if (Platform.OS === 'web') return;
  if (kind === 'tick') {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    return;
  }
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  Vibration.vibrate(kind === 'end' ? [0, 400, 200, 400] : [0, 250]);
}

const HABIT_CHANNEL_ID = 'habit-reminders';
let habitChannelReady = false;

/** Tägliche Erinnerung für eine Gewohnheit. Liefert die Notification-ID (oder null). */
export async function scheduleDailyReminder(title: string, body: string, time: string): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) return null;
  try {
    await initRestAlerts();
    if (!(await ensurePermission())) return null;
    if (Platform.OS === 'android' && !habitChannelReady) {
      await Notifications.setNotificationChannelAsync(HABIT_CHANNEL_ID, {
        name: 'Gewohnheiten',
        // eslint-disable-next-line import/namespace
        importance: Notifications.AndroidImportance.DEFAULT,
      });
      habitChannelReady = true;
    }
    return await Notifications.scheduleNotificationAsync({
      content: { title, body },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: Number(m[1]),
        minute: Number(m[2]),
        channelId: HABIT_CHANNEL_ID,
      },
    });
  } catch {
    return null;
  }
}

export const cancelReminder = cancelRestEnd;
