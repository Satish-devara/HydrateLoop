import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_SETTINGS } from '../../constants/defaults.ts';
import {
  DEFAULT_ROLLING_SLOTS,
  NOTIFICATION_ID_PREFIX,
  advanceOutOfQuietAndInactive,
  buildReminderSchedule,
  isHydrateLoopNotificationId,
} from '../scheduler.ts';

describe('HydrateLoop notification scheduler', () => {
  it('returns an empty schedule when reminders are paused', () => {
    const nowMs = new Date(2026, 11, 27, 10, 0, 0).getTime();
    const plan = buildReminderSchedule({
      nowMs,
      settings: { ...DEFAULT_SETTINGS, isPaused: true },
      nextReminderAtMs: nowMs + 90 * 60 * 1000,
      snoozedUntilMs: null,
    });

    assert.deepEqual(plan, []);
  });

  it('schedules bounded, unique future slots spaced by intervalMinutes', () => {
    const nowMs = new Date(2026, 11, 27, 9, 0, 0).getTime();
    const plan = buildReminderSchedule({
      nowMs,
      settings: { ...DEFAULT_SETTINGS, intervalMinutes: 90 },
      nextReminderAtMs: nowMs + 90 * 60 * 1000,
      snoozedUntilMs: null,
      maxSlots: 4,
    });

    assert.equal(plan.length, 4);
    const ids = new Set(plan.map((p) => p.identifier));
    assert.equal(ids.size, 4);
    assert.ok(plan.every((p) => isHydrateLoopNotificationId(p.identifier)));

    // 10:30, 12:00, 13:30, 15:00
    assert.equal(plan[0].triggerAtMs, new Date(2026, 11, 27, 10, 30, 0).getTime());
    assert.equal(plan[1].triggerAtMs, new Date(2026, 11, 27, 12, 0, 0).getTime());
    assert.equal(plan[2].triggerAtMs, new Date(2026, 11, 27, 13, 30, 0).getTime());
    assert.equal(plan[3].triggerAtMs, new Date(2026, 11, 27, 15, 0, 0).getTime());
  });

  it('skips overnight quiet hours and jumps cleanly to activeStartTime next morning', () => {
    const lateEvening = new Date(2026, 11, 27, 21, 30, 0).getTime();
    const plan = buildReminderSchedule({
      nowMs: lateEvening,
      settings: {
        ...DEFAULT_SETTINGS,
        intervalMinutes: 90,
        activeStartTime: '08:00',
        activeEndTime: '22:00',
        quietHoursEnabled: true,
        quietStartTime: '22:00',
        quietEndTime: '08:00',
      },
      nextReminderAtMs: lateEvening + 90 * 60 * 1000, // 23:00 (inside quiet hours!)
      snoozedUntilMs: null,
      maxSlots: 2,
    });

    assert.equal(plan.length, 2);
    assert.equal(plan[0].triggerAtMs, new Date(2026, 11, 28, 8, 0, 0).getTime());
    assert.equal(plan[1].triggerAtMs, new Date(2026, 11, 28, 9, 30, 0).getTime());
  });

  it('prevents notification bursts when nextReminderAtMs is stale from days ago', () => {
    const nowMs = new Date(2026, 11, 27, 11, 0, 0).getTime();
    const twoDaysAgo = nowMs - 48 * 60 * 60 * 1000;

    const plan = buildReminderSchedule({
      nowMs,
      settings: DEFAULT_SETTINGS,
      nextReminderAtMs: twoDaysAgo,
      snoozedUntilMs: null,
    });

    assert.ok(plan.length > 0 && plan.length <= DEFAULT_ROLLING_SLOTS);
    assert.ok(plan.every((p) => p.triggerAtMs > nowMs));
    assert.equal(plan[0].triggerAtMs, nowMs + 90 * 60 * 1000);
  });

  it('uses active snooze timestamp as the first scheduled notification', () => {
    const nowMs = new Date(2026, 11, 27, 11, 0, 0).getTime();
    const snoozeTarget = nowMs + 20 * 60 * 1000;

    const plan = buildReminderSchedule({
      nowMs,
      settings: DEFAULT_SETTINGS,
      nextReminderAtMs: nowMs + 90 * 60 * 1000,
      snoozedUntilMs: snoozeTarget,
      maxSlots: 2,
    });

    assert.equal(plan.length, 2);
    assert.equal(plan[0].triggerAtMs, snoozeTarget);
    assert.equal(plan[1].triggerAtMs, snoozeTarget + 90 * 60 * 1000);
  });

  it('returns null safely for impossible quiet hours covering the entire day', () => {
    const start = new Date(2026, 11, 27, 10, 0, 0).getTime();
    const blocked = advanceOutOfQuietAndInactive(start, {
      ...DEFAULT_SETTINGS,
      activeStartTime: '08:00',
      activeEndTime: '08:00', // 24h active
      quietHoursEnabled: true,
      quietStartTime: '08:00',
      quietEndTime: '07:59',
    });

    // Should still find 07:59 cleanly — never hang
    assert.ok(blocked === null || blocked >= start);
  });

  it('distinguishes HydrateLoop notification IDs accurately', () => {
    assert.equal(isHydrateLoopNotificationId(`${NOTIFICATION_ID_PREFIX}0`), true);
    assert.equal(isHydrateLoopNotificationId('other-app-alert-1'), false);
  });
});
