import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { DEFAULT_SETTINGS } from '../../constants/defaults.ts';
import type { HydrationCheckIn, ReminderEvent } from '../../types/hydration.ts';
import {
  buildDailyAiStats,
  buildWeeklyAiStats,
  extractRecentSkipReasons,
} from '../aiStats.ts';

describe('AI anonymized habit stats builder', () => {
  it('excludes email/identifiers and counts today accurately', () => {
    const now = new Date(2026, 11, 27, 15, 0, 0);
    const yesterday = new Date(2026, 11, 26, 15, 0, 0);
    const settings = { ...DEFAULT_SETTINGS, otpEmail: 'private@example.com' };

    const checkIns: HydrationCheckIn[] = [
      { id: 'c1', completedAt: now.toISOString(), source: 'manual' },
      { id: 'c2', completedAt: now.toISOString(), source: 'reminder' },
      { id: 'c3', completedAt: yesterday.toISOString(), source: 'reminder' },
    ];
    const events: ReminderEvent[] = [
      { id: 'e1', type: 'snoozed', occurredAt: now.toISOString(), snoozeMinutes: 10 },
      { id: 'e2', type: 'skipped', occurredAt: now.toISOString(), reason: 'meeting' },
    ];

    const payload = buildDailyAiStats(checkIns, events, settings, now);
    assert.equal(payload.completedToday, 2);
    assert.equal(payload.snoozedToday, 1);
    assert.equal(payload.skippedToday, 1);
    assert.equal(JSON.stringify(payload).includes('private@example.com'), false);
    assert.equal(JSON.stringify(payload).includes('c1'), false);
  });

  it('builds 7-day rolling weekly buckets and deduplicates skip reasons', () => {
    const now = new Date(2026, 11, 27, 12, 0, 0);
    const twoDaysAgo = new Date(2026, 11, 25, 10, 0, 0);
    const oldDate = new Date(2026, 11, 10, 10, 0, 0);

    const checkIns: HydrationCheckIn[] = [
      { id: '1', completedAt: now.toISOString(), source: 'manual' },
      { id: '2', completedAt: twoDaysAgo.toISOString(), source: 'manual' },
      { id: '3', completedAt: oldDate.toISOString(), source: 'manual' },
    ];
    const events: ReminderEvent[] = [
      { id: 'e1', type: 'skipped', occurredAt: now.toISOString(), reason: 'Commuting' },
      { id: 'e2', type: 'skipped', occurredAt: twoDaysAgo.toISOString(), reason: 'commuting' },
      { id: 'e3', type: 'skipped', occurredAt: twoDaysAgo.toISOString(), reason: 'In class' },
    ];

    const weekly = buildWeeklyAiStats(checkIns, events, DEFAULT_SETTINGS, now);
    assert.equal(weekly.days.length, 7);
    assert.equal(weekly.days[6].completed, 1);
    assert.equal(weekly.days[4].completed, 1);
    assert.equal(
      weekly.days.reduce((sum, d) => sum + d.completed, 0),
      2,
    );

    const reasons = extractRecentSkipReasons(events);
    assert.deepEqual(reasons, ['Commuting', 'In class']);
  });
});
