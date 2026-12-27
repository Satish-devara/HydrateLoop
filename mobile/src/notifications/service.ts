import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { ReminderSettings } from '@/types/hydration';

import {
  NOTIFICATION_CHANNEL_ID,
  TEST_NOTIFICATION_ID,
  buildReminderSchedule,
  isHydrateLoopNotificationId,
} from './scheduler';

export type NotificationPermissionState = 'granted' | 'denied' | 'undetermined' | 'unavailable';

let handlerConfigured = false;

/**
 * Ensures notifications display cleanly as banners even while HydrateLoop is open.
 */
export function configureNotificationHandler(): void {
  if (Platform.OS === 'web' || handlerConfigured) {
    return;
  }

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  handlerConfigured = true;
}

/**
 * Creates the Android 8+ notification channel used for hydration reminders.
 */
export async function ensureAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }

  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_ID, {
    name: 'Hydration Reminders',
    description: 'Scheduled local reminders to drink water during active hours.',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 150, 200],
    sound: 'default',
    enableVibrate: true,
  });
}

export async function getNotificationPermissionState(): Promise<NotificationPermissionState> {
  if (Platform.OS === 'web') {
    return 'unavailable';
  }

  try {
    const result = await Notifications.getPermissionsAsync();
    if (result.granted) {
      return 'granted';
    }
    return result.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'unavailable';
  }
}

export async function requestNotificationPermission(): Promise<NotificationPermissionState> {
  if (Platform.OS === 'web') {
    return 'unavailable';
  }

  await ensureAndroidNotificationChannel();

  try {
    const result = await Notifications.requestPermissionsAsync({
      android: {},
    });
    if (result.granted) {
      return 'granted';
    }
    return result.canAskAgain ? 'undetermined' : 'denied';
  } catch {
    return 'unavailable';
  }
}

/**
 * Cancels only notifications created by HydrateLoop (preserving any other alerts).
 */
export async function cancelHydrateLoopNotifications(): Promise<void> {
  if (Platform.OS === 'web') {
    return;
  }

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(
    scheduled
      .filter((item) => isHydrateLoopNotificationId(item.identifier))
      .map((item) => Notifications.cancelScheduledNotificationAsync(item.identifier)),
  );
}

/**
 * Reconciles the OS notification queue with the user's current settings and schedule.
 * Always cancels existing HydrateLoop triggers first so duplicates can never accumulate.
 */
export async function syncScheduledNotifications(
  settings: ReminderSettings,
  nextReminderAtMs: number,
  snoozedUntilMs: number | null,
): Promise<number> {
  if (Platform.OS === 'web') {
    return 0;
  }

  configureNotificationHandler();
  await ensureAndroidNotificationChannel();

  const permission = await getNotificationPermissionState();
  await cancelHydrateLoopNotifications();

  if (permission !== 'granted' || settings.isPaused) {
    return 0;
  }

  const plan = buildReminderSchedule({
    nowMs: Date.now(),
    settings,
    nextReminderAtMs,
    snoozedUntilMs,
  });

  await Promise.all(
    plan.map((item) =>
      Notifications.scheduleNotificationAsync({
        identifier: item.identifier,
        content: {
          title: item.title,
          body: item.body,
          sound: 'default',
          data: { route: '/check-in', source: 'hydrateloop_reminder' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: new Date(item.triggerAtMs),
          channelId: Platform.OS === 'android' ? NOTIFICATION_CHANNEL_ID : undefined,
        },
      }),
    ),
  );

  return plan.length;
}

/**
 * Schedules a one-off local notification 3 seconds from now so the user can test
 * banners, sound, and tap-to-open Check-In routing on their OnePlus 11.
 */
export async function sendTestNotification(): Promise<boolean> {
  if (Platform.OS === 'web') {
    return false;
  }

  configureNotificationHandler();
  await ensureAndroidNotificationChannel();

  const permission = await getNotificationPermissionState();
  if (permission !== 'granted') {
    return false;
  }

  await Notifications.cancelScheduledNotificationAsync(TEST_NOTIFICATION_ID).catch(() => {});

  await Notifications.scheduleNotificationAsync({
    identifier: TEST_NOTIFICATION_ID,
    content: {
      title: 'HydrateLoop test reminder',
      body: 'Tap this notification to open your Hydration Check-In screen.',
      sound: 'default',
      data: { route: '/check-in', source: 'hydrateloop_test' },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: new Date(Date.now() + 3000),
      channelId: Platform.OS === 'android' ? NOTIFICATION_CHANNEL_ID : undefined,
    },
  });

  return true;
}
