import type {
  HydrationCheckIn,
  ReminderEvent,
  ReminderSettings,
} from '../types/hydration.ts';

export type ReminderStatus = 'active' | 'paused' | 'quiet_hours' | 'snoozed';

/**
 * Parses a validated "HH:MM" local clock string into minutes since midnight (0..1439).
 */
export function clockTimeToMinutes(time: string): number {
  const [hoursStr, minutesStr] = time.split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return 0;
  }
  return hours * 60 + minutes;
}

/**
 * Returns true if `minuteOfDay` falls within `[startMinute, endMinute)`.
 * Correctly handles overnight windows where `startMinute > endMinute` (e.g. 22:00 → 08:00).
 */
export function isMinuteInWindow(
  minuteOfDay: number,
  startMinute: number,
  endMinute: number,
): boolean {
  if (startMinute === endMinute) {
    return false;
  }
  if (startMinute < endMinute) {
    return minuteOfDay >= startMinute && minuteOfDay < endMinute;
  }
  // Overnight wrap (e.g., 22:00 to 08:00)
  return minuteOfDay >= startMinute || minuteOfDay < endMinute;
}

/**
 * Checks whether a given local Date falls inside configured quiet hours.
 */
export function isInQuietHours(date: Date, settings: ReminderSettings): boolean {
  if (!settings.quietHoursEnabled) {
    return false;
  }
  const nowMinutes = date.getHours() * 60 + date.getMinutes();
  const start = clockTimeToMinutes(settings.quietStartTime);
  const end = clockTimeToMinutes(settings.quietEndTime);
  return isMinuteInWindow(nowMinutes, start, end);
}

/**
 * Checks whether a given local Date falls inside configured active hours.
 */
export function isInActiveHours(date: Date, settings: ReminderSettings): boolean {
  const nowMinutes = date.getHours() * 60 + date.getMinutes();
  const start = clockTimeToMinutes(settings.activeStartTime);
  const end = clockTimeToMinutes(settings.activeEndTime);
  if (start === end) {
    return true;
  }
  return isMinuteInWindow(nowMinutes, start, end);
}

/**
 * Estimates the expected number of hydration check-ins for a day based on active hours
 * and reminder interval. Always returns at least 1 to prevent division by zero.
 */
export function calculateDailyTargetCheckIns(settings: ReminderSettings): number {
  const start = clockTimeToMinutes(settings.activeStartTime);
  const end = clockTimeToMinutes(settings.activeEndTime);
  const spanMinutes = start === end ? 24 * 60 : (end - start + 24 * 60) % (24 * 60);
  const safeInterval = Math.max(15, settings.intervalMinutes);
  return Math.max(1, Math.floor(spanMinutes / safeInterval) + 1);
}

/**
 * Computes daily consistency percentage (0..100).
 */
export function calculateConsistencyPercent(completedCount: number, targetCount: number): number {
  if (targetCount <= 0 || completedCount <= 0) {
    return 0;
  }
  return Math.min(100, Math.round((completedCount / targetCount) * 100));
}

/**
 * Formats a countdown between `nowMs` and `targetMs` as "MM:SS" or "H:MM:SS".
 */
export function formatCountdown(targetMs: number, nowMs: number): string {
  const remainingSeconds = Math.max(0, Math.floor((targetMs - nowMs) / 1000));
  const hours = Math.floor(remainingSeconds / 3600);
  const minutes = Math.floor((remainingSeconds % 3600) / 60);
  const seconds = remainingSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/**
 * Returns true if two Dates share the same local calendar day (YYYY-MM-DD).
 */
export function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

/**
 * Filters check-ins that occurred on the same local day as `referenceDate`.
 */
export function filterTodayCheckIns(
  checkIns: readonly HydrationCheckIn[],
  referenceDate: Date,
): HydrationCheckIn[] {
  return checkIns.filter((item) => isSameLocalDay(new Date(item.completedAt), referenceDate));
}

/**
 * Filters reminder events that occurred on the same local day as `referenceDate`.
 */
export function filterTodayEvents(
  events: readonly ReminderEvent[],
  referenceDate: Date,
): ReminderEvent[] {
  return events.filter((event) => isSameLocalDay(new Date(event.occurredAt), referenceDate));
}

/**
 * Derives the current reminder status pill displayed on the dashboard.
 */
export function getReminderStatus(
  now: Date,
  settings: ReminderSettings,
  snoozedUntilMs: number | null,
): ReminderStatus {
  if (settings.isPaused) {
    return 'paused';
  }
  if (snoozedUntilMs !== null && snoozedUntilMs > now.getTime()) {
    return 'snoozed';
  }
  if (isInQuietHours(now, settings) || !isInActiveHours(now, settings)) {
    return 'quiet_hours';
  }
  return 'active';
}

/**
 * Formats an ISO timestamp into local short clock format (e.g. "09:30 AM" / "14:05").
 */
export function formatLocalTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) {
    return '--:--';
  }
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

/**
 * Computes the next reminder timestamp after a completed check-in or snooze.
 */
export function computeNextReminderTime(nowMs: number, delayMinutes: number): number {
  const safeMinutes = Math.max(1, Math.round(delayMinutes));
  return nowMs + safeMinutes * 60 * 1000;
}

/**
 * Validates an email address format for optional OTP configuration.
 */
export function isValidEmail(email: string): boolean {
  const trimmed = email.trim();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}
