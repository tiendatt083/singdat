import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ROOT = path.resolve(__dirname, '..', '..');

dotenv.config({ path: path.join(SERVER_ROOT, '.env') });

function parsePositiveInt(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

function parseCorsOrigins(raw: string | undefined): string | string[] {
  const trimmed = (raw ?? '*').trim();
  if (!trimmed || trimmed === '*') {
    return '*';
  }
  return trimmed
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

const rawSqlitePath = process.env.SQLITE_PATH?.trim() || './data/singdat.sqlite';
const resolvedSqlitePath = path.isAbsolute(rawSqlitePath)
  ? rawSqlitePath
  : path.resolve(SERVER_ROOT, rawSqlitePath);

export const env = {
  port: parsePositiveInt(process.env.PORT, 3001),
  corsOrigin: parseCorsOrigins(process.env.CORS_ORIGIN),
  databaseUrl: process.env.DATABASE_URL?.trim() || '',
  databaseSsl: (process.env.DATABASE_SSL?.trim().toLowerCase() || 'auto') as
    | 'auto'
    | 'true'
    | 'false',
  sqlitePath: resolvedSqlitePath,
  youtubeApiKey: process.env.YOUTUBE_API_KEY?.trim() || '',
  youtubePlaylistIds: process.env.YOUTUBE_PLAYLIST_IDS?.trim() || '',
  searchCacheTtlDays: parsePositiveInt(process.env.SEARCH_CACHE_TTL_DAYS, 14),
  roomReclaimWindowMinutes: parsePositiveInt(
    process.env.ROOM_RECLAIM_WINDOW_MINUTES,
    10,
  ),
} as const;
