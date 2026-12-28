import { env } from '../config/env.js';
import { PostgresDatabaseAdapter } from './postgres.js';
import { SqliteDatabaseAdapter } from './sqlite.js';
import type { DatabaseAdapter } from './types.js';

export type { DatabaseAdapter, DatabaseEngine, SongUpsertInput } from './types.js';

export function createDatabaseAdapter(): DatabaseAdapter {
  if (env.databaseUrl) {
    console.info('[SingDat DB] Phát hiện DATABASE_URL -> Kết nối PostgreSQL.');
    return new PostgresDatabaseAdapter(env.databaseUrl, env.databaseSsl);
  }

  console.info(
    `[SingDat DB] Chưa có DATABASE_URL -> Tự động dùng SQLite cục bộ (${env.sqlitePath}).`,
  );
  return new SqliteDatabaseAdapter(env.sqlitePath);
}
