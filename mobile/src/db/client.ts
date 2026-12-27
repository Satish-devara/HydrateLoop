import * as SQLite from 'expo-sqlite';
import { Platform } from 'react-native';

import { runMigrations } from './migrations';
import { HydrationRepository } from './repository';
import { DATABASE_NAME } from './schema';
import type { SqlDatabase } from './types';

let repositoryPromise: Promise<HydrationRepository | null> | null = null;

/**
 * Wraps `expo-sqlite`'s SQLiteDatabase to match our minimal SqlDatabase contract.
 */
function adaptExpoDatabase(db: SQLite.SQLiteDatabase): SqlDatabase {
  return {
    execAsync: (source) => db.execAsync(source),
    runAsync: (source, ...params) => db.runAsync(source, ...params),
    getFirstAsync: <T,>(source: string, ...params: (string | number | null)[]) =>
      db.getFirstAsync<T>(source, ...params),
    getAllAsync: <T,>(source: string, ...params: (string | number | null)[]) =>
      db.getAllAsync<T>(source, ...params),
    withTransactionAsync: (task) => db.withTransactionAsync(task),
  };
}

/**
 * Lazily opens the local SQLite database, runs versioned migrations once,
 * and returns a singleton HydrationRepository.
 *
 * Returns `null` on web (Android/iOS target uses native SQLite offline storage).
 */
export function getHydrationRepository(): Promise<HydrationRepository | null> {
  if (Platform.OS === 'web') {
    return Promise.resolve(null);
  }

  if (!repositoryPromise) {
    repositoryPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
      const adapter = adaptExpoDatabase(db);
      await runMigrations(adapter);
      return new HydrationRepository(adapter);
    })().catch((error) => {
      repositoryPromise = null;
      throw error;
    });
  }

  return repositoryPromise;
}
