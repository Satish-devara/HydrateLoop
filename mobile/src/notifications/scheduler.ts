import type { ReminderSettings } from '../types/hydration.ts';
import { clockTimeToMinutes, isInActiveHours, isInQuietHours } from '../utils/hydration.ts';

export const NOTIFICATION_CHANNEL_ID = 'hydration-reminders';
export const NOTIFICATION_ID_PREFIX = 'hydrateloop-reminder-';
export const TEST_NOTIFICATION_ID = 'hydrateloop-test-notification';

/** Maximum future notifications scheduled at once to stay well under OS limits and avoid bursts. */
export const DEFAULT_ROLLING_SLOTS = 12;

/** Minimum lead time so we never schedule a notification in the past or instantaneously. */
const MIN_LEAD_MS = 30 * 1000;

/** Horizon cap (24 hours) so schedules stay fresh and predictable. */
const MAX_HORIZON_MS = 24 * 60 * 60 * 1000;

export interface PlannedNotification {
  identifier: string;
  triggerAtMs: number;
  title: string;
  body: string;
}

export interface BuildScheduleOptions {
  nowMs: number;
  settings: ReminderSettings;
  nextReminderAtMs: number;
  snoozedUntilMs: number | null;
  maxSlots?: number;
}

/**
 * Identifies notifications owned by HydrateLoop so cancellation never touches
 * unrelated app notifications.
 */
export function isHydrateLoopNotificationId(identifier: string): boolean {
  return identifier.startsWith(NOTIFICATION_ID_PREFIX);
}

/**
 * Moves `target` to the next exact start minute of `activeStartTime` or `quietEndTime`
 * depending on why it is currently suppressed. Returns `null` if no valid time is found
 * within 48 hours (e.g. impossible 24/7 quiet hours).
 */
export function advanceOutOfQuietAndInactive(
  candidateMs: number,
  settings: ReminderSettings,
): number | null {
  const cursor = new Date(candidateMs);
  cursor.setSeconds(0, 0);

  // Check up to 48 hours (step in 1-minute jumps only when blocked by a boundary)
  // Using smart boundary jumps makes this O(1) — max 8 iterations in normal configs.
  for (let attempt = 0; attempt < 16; attempt++) {
    if (isInActiveHours(cursor, settings) && !isInQuietHours(cursor, settings)) {
      return cursor.getTime();
    }

    const candidates: number[] = [];

    if (!isInActiveHours(cursor, settings)) {
      candidates.push(nextOccurrenceOfClockTime(cursor, settings.activeStartTime));
    }

    if (isInQuietHours(cursor, settings)) {
      candidates.push(nextOccurrenceOfClockTime(cursor, settings.quietEndTime));
    }

    if (candidates.length === 0) {
      return null;
    }

    const earliest = Math.min(...candidates);
    if (earliest <= cursor.getTime()) {
      // Defensive nudge forward to guarantee termination
      cursor.setTime(cursor.getTime() + 60 * 1000);
    } else {
      cursor.setTime(earliest);
    }

    if (cursor.getTime() - candidateMs > 48 * 60 * 60 * 1000) {
      return null;
    }
  }

  return null;
}

function nextOccurrenceOfClockTime(from: Date, clockTime: string): number {
  const targetMinutes = clockTimeToMinutes(clockTime);
  const hours = Math.floor(targetMinutes / 60);
  const minutes = targetMinutes % 60;

  const next = new Date(from.getTime());
  next.setHours(hours, minutes, 0, 0);

  if (next.getTime() <= from.getTime()) {
    next.setDate(next.getDate() + 1);
  }

  return next.getTime();
}

/**
 * Generates a bounded, duplicate-free rolling list of future hydration notifications.
 *
 * Anti-burst guarantees:
 * 1. Returns [] when reminders are paused.
 * 2. Never schedules triggers in the past (stale targets skip straight to the future).
 * 3. Suppresses quiet hours and inactive hours, jumping cleanly to the next valid window.
 * 4. Caps total scheduled notifications (`DEFAULT_ROLLING_SLOTS`) and horizon (24h).
 */
export function buildReminderSchedule(options: BuildScheduleOptions): PlannedNotification[] {
  const { nowMs, settings, nextReminderAtMs, snoozedUntilMs } = options;
  const maxSlots = Math.max(0, Math.min(options.maxSlots ?? DEFAULT_ROLLING_SLOTS, 24));

  if (settings.isPaused || maxSlots === 0) {
    return [];
  }

  const intervalMs = Math.max(15, Math.round(settings.intervalMinutes)) * 60 * 1000;
  const minAllowedMs = nowMs + MIN_LEAD_MS;
  const horizonMs = nowMs + MAX_HORIZON_MS;

  // Snooze takes precedence when active and in the future
  let anchorMs =
    snoozedUntilMs !== null && snoozedUntilMs > minAllowedMs
      ? snoozedUntilMs
      : nextReminderAtMs;

  // Anti-burst: if the stored reminder timestamp is stale (missed reminders / phone off),
  // jump forward cleanly to a fresh future slot instead of replaying old alerts.
  if (anchorMs < minAllowedMs) {
    anchorMs = nowMs + intervalMs;
  }

  const plan: PlannedNotification[] = [];
  let cursorMs = anchorMs;

  while (plan.length < maxSlots && cursorMs <= horizonMs) {
    const validMs = advanceOutOfQuietAndInactive(cursorMs, settings);
    if (validMs === null || validMs > horizonMs) {
      break;
    }

    const index = plan.length;
    plan.push({
      identifier: `${NOTIFICATION_ID_PREFIX}${index}`,
      triggerAtMs: validMs,
      title: 'Time for a water check-in',
      body: 'Take a quick sip and tap to log your HydrateLoop check-in.',
    });

    cursorMs = validMs + intervalMs;
  }

  return plan;
}
