import { MIGRATIONS } from './schema.ts';
import type { SqlDatabase } from './types.ts';

/**
 * Applies pending versioned SQLite migrations in ascending order.
 * Safe to call on every app launch — already-applied versions are skipped.
 */
export async function runMigrations(db: SqlDatabase): Promise<number> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL
    );
  `);

  const rows = await db.getAllAsync<{ version: number }>(
    'SELECT version FROM schema_migrations ORDER BY version ASC',
  );
  const applied = new Set(rows.map((row) => row.version));

  let latestVersion = rows.length > 0 ? rows[rows.length - 1].version : 0;

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) {
      continue;
    }

    await db.withTransactionAsync(async () => {
      await db.execAsync(migration.sql);
      await db.runAsync(
        'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)',
        migration.version,
        migration.name,
        new Date().toISOString(),
      );
    });

    latestVersion = Math.max(latestVersion, migration.version);
  }

  return latestVersion;
}
