import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_SETTINGS } from '../../constants/defaults.ts';
import type { HydrationCheckIn, ReminderEvent } from '../../types/hydration.ts';
import {
  calculateConsistencyPercent,
  calculateDailyTargetCheckIns,
  clockTimeToMinutes,
  computeNextReminderTime,
  filterTodayCheckIns,
  filterTodayEvents,
  formatCountdown,
  getReminderStatus,
  isInQuietHours,
  isMinuteInWindow,
  isValidEmail,
} from '../hydration.ts';

describe('Hydration pure utilities', () => {
  it('converts HH:MM clock strings to minutes since midnight', () => {
    assert.equal(clockTimeToMinutes('00:00'), 0);
    assert.equal(clockTimeToMinutes('08:30'), 510);
    assert.equal(clockTimeToMinutes('22:00'), 1320);
    assert.equal(clockTimeToMinutes('invalid'), 0);
  });

  it('handles normal and overnight time windows accurately', () => {
    // Daytime window: 08:00 (480) to 22:00 (1320)
    assert.equal(isMinuteInWindow(480, 480, 1320), true);
    assert.equal(isMinuteInWindow(1319, 480, 1320), true);
    assert.equal(isMinuteInWindow(1320, 480, 1320), false);
    assert.equal(isMinuteInWindow(479, 480, 1320), false);

    // Overnight quiet hours: 22:00 (1320) to 08:00 (480)
    assert.equal(isMinuteInWindow(1380, 1320, 480), true); // 23:00
    assert.equal(isMinuteInWindow(120, 1320, 480), true); // 02:00
    assert.equal(isMinuteInWindow(480, 1320, 480), false); // 08:00 ends quiet hours
    assert.equal(isMinuteInWindow(720, 1320, 480), false); // 12:00
  });

  it('detects quiet hours only when enabled', () => {
    const lateNight = new Date(2026, 11, 27, 23, 30, 0);
    assert.equal(isInQuietHours(lateNight, { ...DEFAULT_SETTINGS, quietHoursEnabled: true }), true);
    assert.equal(isInQuietHours(lateNight, { ...DEFAULT_SETTINGS, quietHoursEnabled: false }), false);
  });

  it('calculates daily check-in targets and consistency percentage', () => {
    // 08:00 to 22:00 = 840 minutes; every 90 min => floor(840/90)+1 = 10 check-ins
    assert.equal(calculateDailyTargetCheckIns(DEFAULT_SETTINGS), 10);
    assert.equal(calculateConsistencyPercent(0, 10), 0);
    assert.equal(calculateConsistencyPercent(5, 10), 50);
    assert.equal(calculateConsistencyPercent(12, 10), 100);
    assert.equal(calculateConsistencyPercent(3, 0), 0);
  });

  it('formats countdown timers safely without negatives', () => {
    const now = 1_000_000;
    assert.equal(formatCountdown(now + 90 * 60 * 1000, now), '1:30:00');
    assert.equal(formatCountdown(now + 12 * 60 * 1000 + 5_000, now), '12:05');
    assert.equal(formatCountdown(now - 10_000, now), '00:00');
  });

  it('derives reminder status precedence correctly', () => {
    const daytime = new Date(2026, 11, 27, 11, 0, 0);
    const lateNight = new Date(2026, 11, 27, 23, 30, 0);

    assert.equal(getReminderStatus(daytime, DEFAULT_SETTINGS, null), 'active');
    assert.equal(getReminderStatus(daytime, { ...DEFAULT_SETTINGS, isPaused: true }, daytime.getTime() + 60_000), 'paused');
    assert.equal(getReminderStatus(daytime, DEFAULT_SETTINGS, daytime.getTime() + 60_000), 'snoozed');
    assert.equal(getReminderStatus(lateNight, DEFAULT_SETTINGS, null), 'quiet_hours');
  });

  it('filters check-ins and events for the current local day', () => {
    const today = new Date(2026, 11, 27, 14, 0, 0);
    const yesterday = new Date(2026, 11, 26, 20, 0, 0);

    const checkIns: HydrationCheckIn[] = [
      { id: '1', completedAt: today.toISOString(), source: 'manual' },
      { id: '2', completedAt: yesterday.toISOString(), source: 'reminder' },
    ];
    const events: ReminderEvent[] = [
      { id: 'e1', type: 'completed', occurredAt: today.toISOString() },
      { id: 'e2', type: 'snoozed', occurredAt: yesterday.toISOString(), snoozeMinutes: 10 },
    ];

    assert.equal(filterTodayCheckIns(checkIns, today).length, 1);
    assert.equal(filterTodayEvents(events, today).length, 1);
  });

  it('computes next reminder timestamps and validates emails', () => {
    const base = 1_700_000_000_000;
    assert.equal(computeNextReminderTime(base, 90), base + 90 * 60 * 1000);
    assert.equal(computeNextReminderTime(base, 0), base + 60 * 1000);

    assert.equal(isValidEmail('satish@example.com'), true);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail(''), false);
  });
});
