import type { ReminderSettings, SnoozeMinutes } from '../types/hydration';

export const APP_NAME = 'HydrateLoop';

export const DEFAULT_REMINDER_INTERVAL_MINUTES = 90;
export const MIN_REMINDER_INTERVAL_MINUTES = 15;
export const MAX_REMINDER_INTERVAL_MINUTES = 240;

export const SNOOZE_OPTIONS_MINUTES: readonly SnoozeMinutes[] = [10, 20, 30] as const;

export const DEFAULT_SETTINGS: ReminderSettings = {
  intervalMinutes: DEFAULT_REMINDER_INTERVAL_MINUTES,
  activeStartTime: '08:00',
  activeEndTime: '22:00',
  quietHoursEnabled: true,
  quietStartTime: '22:00',
  quietEndTime: '08:00',
  isPaused: false,
  cameraPreviewEnabled: false,
  skipOtpEnabled: false,
  otpEmail: null,
  themePreference: 'system',
};

const TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

/**
 * Validates that a string is a 24-hour local clock value in "HH:MM" format.
 */
export function isValidClockTime(value: string): boolean {
  return TIME_PATTERN.test(value);
}

/**
 * Clamps a reminder interval (in minutes) into the supported safe range.
 */
export function normalizeIntervalMinutes(minutes: number): number {
  if (!Number.isFinite(minutes)) {
    return DEFAULT_REMINDER_INTERVAL_MINUTES;
  }
  const rounded = Math.round(minutes);
  return Math.min(MAX_REMINDER_INTERVAL_MINUTES, Math.max(MIN_REMINDER_INTERVAL_MINUTES, rounded));
}

/**
 * Returns a human-readable summary of a reminder interval (e.g. "Every 90 min").
 */
export function formatIntervalLabel(minutes: number): string {
  const safe = normalizeIntervalMinutes(minutes);
  if (safe % 60 === 0) {
    const hours = safe / 60;
    return hours === 1 ? 'Every 1 hr' : `Every ${hours} hrs`;
  }
  return `Every ${safe} min`;
}
