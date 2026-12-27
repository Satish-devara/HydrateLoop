export type ThemePreference = 'system' | 'light' | 'dark';

export type SnoozeMinutes = 10 | 20 | 30;

export type CheckInSource = 'manual' | 'reminder' | 'camera_preview_confirmed';

export type ReminderEventType = 'completed' | 'snoozed' | 'skipped' | 'paused' | 'resumed';

export interface ReminderSettings {
  /** Minutes between hydration reminders (default: 90). */
  intervalMinutes: number;
  /** Local 24-hour time string ("HH:MM") when reminders begin. */
  activeStartTime: string;
  /** Local 24-hour time string ("HH:MM") when reminders end. */
  activeEndTime: string;
  /** Optional quiet hours window ("HH:MM") where reminders are suppressed. */
  quietHoursEnabled: boolean;
  quietStartTime: string;
  quietEndTime: string;
  /** Whether reminders are currently paused by the user. */
  isPaused: boolean;
  /** Whether to show the optional live camera preview on check-in. */
  cameraPreviewEnabled: boolean;
  /** Whether optional backend email OTP confirmation is requested before skipping. */
  skipOtpEnabled: boolean;
  /** Optional email address for skip OTP (stored only if the user enables OTP). */
  otpEmail: string | null;
  /** User-selected theme preference. */
  themePreference: ThemePreference;
}

export interface HydrationCheckIn {
  id: string;
  /** ISO-8601 timestamp when the user confirmed drinking water. */
  completedAt: string;
  /** Optional note (no media references, never photos/videos/audio). */
  source: CheckInSource;
}

export interface ReminderEvent {
  id: string;
  type: ReminderEventType;
  occurredAt: string;
  snoozeMinutes?: SnoozeMinutes;
  reason?: string;
}
