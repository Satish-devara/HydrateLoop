import type {
  CheckInSource,
  HydrationCheckIn,
  ReminderEvent,
  ReminderEventType,
  ReminderSettings,
  SnoozeMinutes,
  ThemePreference,
} from '../types/hydration.ts';

export const DATABASE_NAME = 'hydrateloop.db';
export const SCHEMA_VERSION = 1;

export interface SchemaMigration {
  version: number;
  name: string;
  sql: string;
}

/**
 * Versioned SQLite migrations.
 *
 * Privacy contract: strictly no columns for photos, videos, audio,
 * GPS coordinates, or unsolicited sensor telemetry.
 */
export const MIGRATIONS: readonly SchemaMigration[] = [
  {
    version: 1,
    name: 'initial_hydration_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS settings (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        interval_minutes INTEGER NOT NULL,
        active_start_time TEXT NOT NULL,
        active_end_time TEXT NOT NULL,
        quiet_hours_enabled INTEGER NOT NULL CHECK (quiet_hours_enabled IN (0, 1)),
        quiet_start_time TEXT NOT NULL,
        quiet_end_time TEXT NOT NULL,
        is_paused INTEGER NOT NULL CHECK (is_paused IN (0, 1)),
        camera_preview_enabled INTEGER NOT NULL CHECK (camera_preview_enabled IN (0, 1)),
        skip_otp_enabled INTEGER NOT NULL CHECK (skip_otp_enabled IN (0, 1)),
        otp_email TEXT,
        theme_preference TEXT NOT NULL CHECK (theme_preference IN ('system', 'light', 'dark')),
        next_reminder_at_ms INTEGER,
        snoozed_until_ms INTEGER,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS check_ins (
        id TEXT PRIMARY KEY,
        completed_at TEXT NOT NULL,
        source TEXT NOT NULL CHECK (source IN ('manual', 'reminder', 'camera_preview_confirmed'))
      );

      CREATE TABLE IF NOT EXISTS reminder_events (
        id TEXT PRIMARY KEY,
        type TEXT NOT NULL CHECK (type IN ('completed', 'snoozed', 'skipped', 'paused', 'resumed')),
        occurred_at TEXT NOT NULL,
        snooze_minutes INTEGER CHECK (snooze_minutes IS NULL OR snooze_minutes IN (10, 20, 30)),
        reason TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_check_ins_completed_at
        ON check_ins (completed_at DESC);

      CREATE INDEX IF NOT EXISTS idx_reminder_events_occurred_at
        ON reminder_events (occurred_at DESC);
    `,
  },
];

export interface SettingsRow {
  id: number;
  interval_minutes: number;
  active_start_time: string;
  active_end_time: string;
  quiet_hours_enabled: number;
  quiet_start_time: string;
  quiet_end_time: string;
  is_paused: number;
  camera_preview_enabled: number;
  skip_otp_enabled: number;
  otp_email: string | null;
  theme_preference: string;
  next_reminder_at_ms: number | null;
  snoozed_until_ms: number | null;
  updated_at: string;
}

export interface CheckInRow {
  id: string;
  completed_at: string;
  source: string;
}

export interface ReminderEventRow {
  id: string;
  type: string;
  occurred_at: string;
  snooze_minutes: number | null;
  reason: string | null;
}

export function mapSettingsRow(row: SettingsRow): {
  settings: ReminderSettings;
  nextReminderAtMs: number | null;
  snoozedUntilMs: number | null;
} {
  return {
    settings: {
      intervalMinutes: row.interval_minutes,
      activeStartTime: row.active_start_time,
      activeEndTime: row.active_end_time,
      quietHoursEnabled: row.quiet_hours_enabled === 1,
      quietStartTime: row.quiet_start_time,
      quietEndTime: row.quiet_end_time,
      isPaused: row.is_paused === 1,
      cameraPreviewEnabled: row.camera_preview_enabled === 1,
      skipOtpEnabled: row.skip_otp_enabled === 1,
      otpEmail: row.otp_email,
      themePreference: row.theme_preference as ThemePreference,
    },
    nextReminderAtMs: row.next_reminder_at_ms,
    snoozedUntilMs: row.snoozed_until_ms,
  };
}

export function mapCheckInRow(row: CheckInRow): HydrationCheckIn {
  return {
    id: row.id,
    completedAt: row.completed_at,
    source: row.source as CheckInSource,
  };
}

export function mapReminderEventRow(row: ReminderEventRow): ReminderEvent {
  const event: ReminderEvent = {
    id: row.id,
    type: row.type as ReminderEventType,
    occurredAt: row.occurred_at,
  };
  if (row.snooze_minutes === 10 || row.snooze_minutes === 20 || row.snooze_minutes === 30) {
    event.snoozeMinutes = row.snooze_minutes as SnoozeMinutes;
  }
  if (row.reason !== null) {
    event.reason = row.reason;
  }
  return event;
}
