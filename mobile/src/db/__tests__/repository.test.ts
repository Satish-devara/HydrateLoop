import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { describe, it } from 'node:test';

import { DEFAULT_SETTINGS } from '../../constants/defaults.ts';
import { runMigrations } from '../migrations.ts';
import { HydrationRepository } from '../repository.ts';
import { SCHEMA_VERSION } from '../schema.ts';
import type { SqlDatabase, SqlParam } from '../types.ts';

function createInMemorySqliteAdapter(): SqlDatabase & { raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');

  return {
    raw,
    async execAsync(source: string) {
      raw.exec(source);
    },
    async runAsync(source: string, ...params: SqlParam[]) {
      const stmt = raw.prepare(source);
      stmt.run(...params);
    },
    async getFirstAsync<T>(source: string, ...params: SqlParam[]): Promise<T | null> {
      const stmt = raw.prepare(source);
      const row = stmt.get(...params) as T | undefined;
      return row ?? null;
    },
    async getAllAsync<T>(source: string, ...params: SqlParam[]): Promise<T[]> {
      const stmt = raw.prepare(source);
      return stmt.all(...params) as T[];
    },
    async withTransactionAsync(task: () => Promise<void>) {
      raw.exec('BEGIN IMMEDIATE');
      try {
        await task();
        raw.exec('COMMIT');
      } catch (err) {
        raw.exec('ROLLBACK');
        throw err;
      }
    },
  };
}

describe('Hydration SQLite migrations & repository', () => {
  it('applies versioned migrations idempotently and stores zero media/location tables', async () => {
    const db = createInMemorySqliteAdapter();

    const v1 = await runMigrations(db);
    assert.equal(v1, SCHEMA_VERSION);

    // Second run must be a safe no-op
    const v2 = await runMigrations(db);
    assert.equal(v2, SCHEMA_VERSION);

    const tables = await db.getAllAsync<{ name: string }>(
      "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    );
    const tableNames = tables.map((t) => t.name);
    assert.deepEqual(tableNames, ['check_ins', 'reminder_events', 'schema_migrations', 'settings']);
  });

  it('initializes default settings on first load and persists updates', async () => {
    const db = createInMemorySqliteAdapter();
    await runMigrations(db);
    const repo = new HydrationRepository(db);

    const firstNow = 1_700_000_000_000;
    const initial = await repo.loadState(firstNow);
    assert.deepEqual(initial.settings, DEFAULT_SETTINGS);
    assert.equal(initial.checkIns.length, 0);
    assert.equal(initial.events.length, 0);
    assert.equal(initial.nextReminderAtMs, firstNow + 90 * 60 * 1000);

    const updatedSettings = {
      ...DEFAULT_SETTINGS,
      intervalMinutes: 60,
      themePreference: 'dark' as const,
      isPaused: true,
      otpEmail: 'user@example.com',
    };
    const nextMs = firstNow + 60 * 60 * 1000;
    await repo.saveSettings(updatedSettings, nextMs, null);

    const reloaded = await repo.loadState(firstNow + 5000);
    assert.deepEqual(reloaded.settings, updatedSettings);
    assert.equal(reloaded.nextReminderAtMs, nextMs);
    assert.equal(reloaded.snoozedUntilMs, null);
  });

  it('records check-ins, snoozes, skips, and handles SQL-like input safely via parameters', async () => {
    const db = createInMemorySqliteAdapter();
    await runMigrations(db);
    const repo = new HydrationRepository(db);
    const baseMs = 1_700_000_000_000;
    await repo.loadState(baseMs);

    const t1 = new Date(baseMs).toISOString();
    const t2 = new Date(baseMs + 10_000).toISOString();
    const t3 = new Date(baseMs + 20_000).toISOString();

    await repo.recordCheckIn(
      { id: 'ci-1', completedAt: t1, source: 'reminder' },
      { id: 'ev-1', type: 'completed', occurredAt: t1 },
      baseMs + 90 * 60 * 1000,
    );

    await repo.recordEvent(
      { id: 'ev-2', type: 'snoozed', occurredAt: t2, snoozeMinutes: 20 },
      baseMs + 20 * 60 * 1000,
      baseMs + 20 * 60 * 1000,
    );

    // Injection-like string must be stored literally, never executed
    const trickyReason = "meeting'); DROP TABLE check_ins; --";
    await repo.recordEvent(
      { id: 'ev-3', type: 'skipped', occurredAt: t3, reason: trickyReason },
      baseMs + 90 * 60 * 1000,
      null,
    );

    const state = await repo.loadState(baseMs + 30_000);
    assert.equal(state.checkIns.length, 1);
    assert.equal(state.checkIns[0].id, 'ci-1');
    assert.equal(state.events.length, 3);
    // Most recent first
    assert.equal(state.events[0].id, 'ev-3');
    assert.equal(state.events[0].reason, trickyReason);
    assert.equal(state.events[1].snoozeMinutes, 20);
    assert.equal(state.events[2].type, 'completed');
    assert.equal(state.snoozedUntilMs, null);
  });

  it('enforces CHECK constraints on invalid snooze durations and sources', async () => {
    const db = createInMemorySqliteAdapter();
    await runMigrations(db);
    const repo = new HydrationRepository(db);
    await repo.loadState(1_700_000_000_000);

    await assert.rejects(
      () =>
        db.runAsync(
          'INSERT INTO check_ins (id, completed_at, source) VALUES (?, ?, ?)',
          'bad-1',
          new Date().toISOString(),
          'photo_uploaded',
        ),
    );

    await assert.rejects(
      () =>
        db.runAsync(
          'INSERT INTO reminder_events (id, type, occurred_at, snooze_minutes, reason) VALUES (?, ?, ?, ?, ?)',
          'bad-ev',
          'snoozed',
          new Date().toISOString(),
          45,
          null,
        ),
    );
  });

  it('clears all local data and resets defaults cleanly', async () => {
    const db = createInMemorySqliteAdapter();
    await runMigrations(db);
    const repo = new HydrationRepository(db);
    const nowMs = 1_700_000_000_000;
    await repo.loadState(nowMs);

    await repo.recordCheckIn(
      { id: 'ci-x', completedAt: new Date(nowMs).toISOString(), source: 'manual' },
      { id: 'ev-x', type: 'completed', occurredAt: new Date(nowMs).toISOString() },
      nowMs + 90 * 60 * 1000,
    );
    await repo.saveSettings({ ...DEFAULT_SETTINGS, intervalMinutes: 45 }, nowMs + 45 * 60 * 1000, null);

    const resetState = await repo.clearAllData(nowMs + 1000);
    assert.deepEqual(resetState.settings, DEFAULT_SETTINGS);
    assert.equal(resetState.checkIns.length, 0);
    assert.equal(resetState.events.length, 0);

    const afterReload = await repo.loadState(nowMs + 2000);
    assert.equal(afterReload.checkIns.length, 0);
    assert.equal(afterReload.events.length, 0);
    assert.equal(afterReload.settings.intervalMinutes, 90);
  });
});
