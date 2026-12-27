import { DEFAULT_SETTINGS } from '../constants/defaults.ts';
import type { HydrationCheckIn, ReminderEvent, ReminderSettings } from '../types/hydration.ts';
import { computeNextReminderTime } from '../utils/hydration.ts';
import {
  mapCheckInRow,
  mapReminderEventRow,
  mapSettingsRow,
  type CheckInRow,
  type ReminderEventRow,
  type SettingsRow,
} from './schema.ts';
import type { SqlDatabase } from './types.ts';

export interface PersistedHydrationState {
  settings: ReminderSettings;
  checkIns: HydrationCheckIn[];
  events: ReminderEvent[];
  nextReminderAtMs: number;
  snoozedUntilMs: number | null;
}

const DEFAULT_HISTORY_LIMIT = 200;

/**
 * Parameterized SQLite repository for HydrateLoop offline persistence.
 * Every query uses positional `?` placeholders — zero string interpolation.
 */
export class HydrationRepository {
  private readonly db: SqlDatabase;

  constructor(db: SqlDatabase) {
    this.db = db;
  }

  async loadState(nowMs: number = Date.now()): Promise<PersistedHydrationState> {
    const settingsRow = await this.db.getFirstAsync<SettingsRow>(
      'SELECT * FROM settings WHERE id = 1',
    );

    if (!settingsRow) {
      const initialNextMs = computeNextReminderTime(nowMs, DEFAULT_SETTINGS.intervalMinutes);
      await this.saveSettings(DEFAULT_SETTINGS, initialNextMs, null);
      return {
        settings: DEFAULT_SETTINGS,
        checkIns: [],
        events: [],
        nextReminderAtMs: initialNextMs,
        snoozedUntilMs: null,
      };
    }

    const mappedSettings = mapSettingsRow(settingsRow);
    const checkInRows = await this.db.getAllAsync<CheckInRow>(
      'SELECT id, completed_at, source FROM check_ins ORDER BY completed_at DESC LIMIT ?',
      DEFAULT_HISTORY_LIMIT,
    );
    const eventRows = await this.db.getAllAsync<ReminderEventRow>(
      'SELECT id, type, occurred_at, snooze_minutes, reason FROM reminder_events ORDER BY occurred_at DESC LIMIT ?',
      DEFAULT_HISTORY_LIMIT,
    );

    const nextReminderAtMs =
      mappedSettings.nextReminderAtMs ??
      computeNextReminderTime(nowMs, mappedSettings.settings.intervalMinutes);

    return {
      settings: mappedSettings.settings,
      checkIns: checkInRows.map(mapCheckInRow),
      events: eventRows.map(mapReminderEventRow),
      nextReminderAtMs,
      snoozedUntilMs: mappedSettings.snoozedUntilMs,
    };
  }

  async saveSettings(
    settings: ReminderSettings,
    nextReminderAtMs: number,
    snoozedUntilMs: number | null,
  ): Promise<void> {
    await this.db.runAsync(
      `INSERT INTO settings (
        id,
        interval_minutes,
        active_start_time,
        active_end_time,
        quiet_hours_enabled,
        quiet_start_time,
        quiet_end_time,
        is_paused,
        camera_preview_enabled,
        skip_otp_enabled,
        otp_email,
        theme_preference,
        next_reminder_at_ms,
        snoozed_until_ms,
        updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        interval_minutes = excluded.interval_minutes,
        active_start_time = excluded.active_start_time,
        active_end_time = excluded.active_end_time,
        quiet_hours_enabled = excluded.quiet_hours_enabled,
        quiet_start_time = excluded.quiet_start_time,
        quiet_end_time = excluded.quiet_end_time,
        is_paused = excluded.is_paused,
        camera_preview_enabled = excluded.camera_preview_enabled,
        skip_otp_enabled = excluded.skip_otp_enabled,
        otp_email = excluded.otp_email,
        theme_preference = excluded.theme_preference,
        next_reminder_at_ms = excluded.next_reminder_at_ms,
        snoozed_until_ms = excluded.snoozed_until_ms,
        updated_at = excluded.updated_at`,
      settings.intervalMinutes,
      settings.activeStartTime,
      settings.activeEndTime,
      settings.quietHoursEnabled ? 1 : 0,
      settings.quietStartTime,
      settings.quietEndTime,
      settings.isPaused ? 1 : 0,
      settings.cameraPreviewEnabled ? 1 : 0,
      settings.skipOtpEnabled ? 1 : 0,
      settings.otpEmail,
      settings.themePreference,
      nextReminderAtMs,
      snoozedUntilMs,
      new Date().toISOString(),
    );
  }

  async recordCheckIn(
    checkIn: HydrationCheckIn,
    event: ReminderEvent,
    nextReminderAtMs: number,
  ): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        'INSERT INTO check_ins (id, completed_at, source) VALUES (?, ?, ?)',
        checkIn.id,
        checkIn.completedAt,
        checkIn.source,
      );
      await this.db.runAsync(
        'INSERT INTO reminder_events (id, type, occurred_at, snooze_minutes, reason) VALUES (?, ?, ?, ?, ?)',
        event.id,
        event.type,
        event.occurredAt,
        event.snoozeMinutes ?? null,
        event.reason ?? null,
      );
      await this.db.runAsync(
        'UPDATE settings SET next_reminder_at_ms = ?, snoozed_until_ms = NULL, updated_at = ? WHERE id = 1',
        nextReminderAtMs,
        new Date().toISOString(),
      );
    });
  }

  async recordEvent(
    event: ReminderEvent,
    nextReminderAtMs: number,
    snoozedUntilMs: number | null,
  ): Promise<void> {
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync(
        'INSERT INTO reminder_events (id, type, occurred_at, snooze_minutes, reason) VALUES (?, ?, ?, ?, ?)',
        event.id,
        event.type,
        event.occurredAt,
        event.snoozeMinutes ?? null,
        event.reason ?? null,
      );
      await this.db.runAsync(
        'UPDATE settings SET next_reminder_at_ms = ?, snoozed_until_ms = ?, updated_at = ? WHERE id = 1',
        nextReminderAtMs,
        snoozedUntilMs,
        new Date().toISOString(),
      );
    });
  }

  async clearAllData(nowMs: number = Date.now()): Promise<PersistedHydrationState> {
    const initialNextMs = computeNextReminderTime(nowMs, DEFAULT_SETTINGS.intervalMinutes);
    await this.db.withTransactionAsync(async () => {
      await this.db.runAsync('DELETE FROM check_ins');
      await this.db.runAsync('DELETE FROM reminder_events');
      await this.db.runAsync('DELETE FROM settings');
    });
    await this.saveSettings(DEFAULT_SETTINGS, initialNextMs, null);
    return {
      settings: DEFAULT_SETTINGS,
      checkIns: [],
      events: [],
      nextReminderAtMs: initialNextMs,
      snoozedUntilMs: null,
    };
  }
}
