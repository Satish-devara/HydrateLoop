/**
 * Primitive parameter types accepted by parameterized SQLite queries.
 */
export type SqlParam = string | number | null;

/**
 * Minimal async SQLite interface satisfied by `expo-sqlite`'s SQLiteDatabase
 * and easily adapted to Node's built-in `node:sqlite` for real SQL unit tests.
 */
export interface SqlDatabase {
  execAsync(source: string): Promise<void>;
  runAsync(source: string, ...params: SqlParam[]): Promise<unknown>;
  getFirstAsync<T>(source: string, ...params: SqlParam[]): Promise<T | null>;
  getAllAsync<T>(source: string, ...params: SqlParam[]): Promise<T[]>;
  withTransactionAsync(task: () => Promise<void>): Promise<void>;
}
