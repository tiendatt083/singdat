import { Pool } from 'pg';
import type { Category, Song, SongSource } from '@singdat/shared';
import { rankAndPaginateSongs } from './ranking.js';
import type {
  DatabaseAdapter,
  SearchCacheEntry,
  SongQueryResult,
  SongUpsertInput,
} from './types.js';

interface PostgresSongRow {
  id: string;
  video_id: string;
  title: string;
  normalized_title: string;
  thumbnail: string;
  channel: string;
  category: string;
  is_featured: boolean;
  view_count: string | number;
  source: string;
  created_at: Date | string;
}

interface PostgresCacheRow {
  cache_key: string;
  fetched_at: string | number;
}

function mapRowToSong(row: PostgresSongRow): Song {
  return {
    id: row.id,
    videoId: row.video_id,
    title: row.title,
    normalizedTitle: row.normalized_title,
    thumbnail: row.thumbnail,
    channel: row.channel,
    category: row.category as Category,
    isFeatured: Boolean(row.is_featured),
    viewCount: Number(row.view_count ?? 0),
    source: row.source as SongSource,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : String(row.created_at),
  };
}

function shouldUseSsl(
  connectionString: string,
  sslMode: 'auto' | 'true' | 'false',
): boolean {
  if (sslMode === 'true') return true;
  if (sslMode === 'false') return false;
  const isLocal =
    connectionString.includes('localhost') ||
    connectionString.includes('127.0.0.1');
  return !isLocal;
}

export class PostgresDatabaseAdapter implements DatabaseAdapter {
  readonly engine = 'postgres' as const;
  private readonly pool: Pool;

  constructor(connectionString: string, sslMode: 'auto' | 'true' | 'false') {
    this.pool = new Pool({
      connectionString,
      ssl: shouldUseSsl(connectionString, sslMode)
        ? { rejectUnauthorized: false }
        : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
    });
  }

  async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS songs (
        id TEXT PRIMARY KEY,
        video_id TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        normalized_title TEXT NOT NULL,
        thumbnail TEXT NOT NULL,
        channel TEXT NOT NULL,
        category TEXT NOT NULL,
        is_featured BOOLEAN NOT NULL DEFAULT FALSE,
        view_count BIGINT NOT NULL DEFAULT 0,
        source TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );

      ALTER TABLE songs ADD COLUMN IF NOT EXISTS view_count BIGINT NOT NULL DEFAULT 0;
      CREATE INDEX IF NOT EXISTS idx_songs_category ON songs(category);
      CREATE INDEX IF NOT EXISTS idx_songs_normalized_title ON songs(normalized_title);
      CREATE INDEX IF NOT EXISTS idx_songs_featured ON songs(is_featured DESC, view_count DESC, created_at DESC);

      CREATE TABLE IF NOT EXISTS search_cache (
        cache_key TEXT PRIMARY KEY,
        fetched_at BIGINT NOT NULL
      );

      DO $$
      BEGIN
        IF EXISTS (
          SELECT 1
          FROM information_schema.columns
          WHERE table_name = 'search_cache'
            AND column_name = 'fetched_at'
            AND data_type <> 'bigint'
        ) THEN
          ALTER TABLE search_cache ALTER COLUMN fetched_at DROP DEFAULT;
          ALTER TABLE search_cache
            ALTER COLUMN fetched_at TYPE BIGINT
            USING (EXTRACT(EPOCH FROM fetched_at)::BIGINT * 1000);
        END IF;
      END $$;
    `);
  }

  async close(): Promise<void> {
    await this.pool.end();
  }

  async getSongCount(): Promise<number> {
    const result = await this.pool.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM songs',
    );
    return Number(result.rows[0]?.count ?? 0);
  }

  async upsertSongs(songs: readonly SongUpsertInput[]): Promise<number> {
    if (songs.length === 0) return 0;

    const client = await this.pool.connect();
    let affected = 0;

    try {
      await client.query('BEGIN');
      for (const song of songs) {
        const res = await client.query(
          `INSERT INTO songs (
            id, video_id, title, normalized_title, thumbnail, channel, category, is_featured, view_count, source, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
          ON CONFLICT (video_id) DO UPDATE SET
            title = EXCLUDED.title,
            normalized_title = EXCLUDED.normalized_title,
            thumbnail = EXCLUDED.thumbnail,
            channel = EXCLUDED.channel,
            view_count = GREATEST(songs.view_count, EXCLUDED.view_count),
            is_featured = songs.is_featured OR EXCLUDED.is_featured`,
          [
            song.videoId,
            song.videoId,
            song.title,
            song.normalizedTitle,
            song.thumbnail,
            song.channel,
            song.category,
            Boolean(song.isFeatured),
            Math.max(0, Math.floor(song.viewCount ?? 0)),
            song.source,
          ],
        );
        if ((res.rowCount ?? 0) > 0) {
          affected += 1;
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return affected;
  }

  async getRecommendedSongs(
    category: Category,
    page: number,
    limit: number,
  ): Promise<SongQueryResult> {
    const offset = (page - 1) * limit;

    if (category === 'all') {
      const [countRes, rowsRes] = await Promise.all([
        this.pool.query<{ count: string }>(
          'SELECT COUNT(*)::text AS count FROM songs',
        ),
        this.pool.query<PostgresSongRow>(
          `SELECT * FROM songs
           ORDER BY is_featured DESC, view_count DESC, created_at DESC
           LIMIT $1 OFFSET $2`,
          [limit, offset],
        ),
      ]);

      return {
        items: rowsRes.rows.map(mapRowToSong),
        total: Number(countRes.rows[0]?.count ?? 0),
      };
    }

    const [countRes, rowsRes] = await Promise.all([
      this.pool.query<{ count: string }>(
        'SELECT COUNT(*)::text AS count FROM songs WHERE category = $1',
        [category],
      ),
      this.pool.query<PostgresSongRow>(
        `SELECT * FROM songs
         WHERE category = $1
         ORDER BY is_featured DESC, view_count DESC, created_at DESC
         LIMIT $2 OFFSET $3`,
        [category, limit, offset],
      ),
    ]);

    return {
      items: rowsRes.rows.map(mapRowToSong),
      total: Number(countRes.rows[0]?.count ?? 0),
    };
  }

  async searchLocalSongs(
    normalizedQuery: string,
    tokens: readonly string[],
    category: Category,
    page: number,
    limit: number,
  ): Promise<SongQueryResult> {
    if (!normalizedQuery || tokens.length === 0) {
      return this.getRecommendedSongs(category, page, limit);
    }

    const NOISE_TOKENS = new Set([
      'karaoke',
      'beat',
      'tone',
      'nam',
      'nu',
      'nhac',
      'song',
      'remix',
      'vinahouse',
      'dj',
      'official',
      'video',
      'mv',
      'goc',
      'chuan',
      'hd',
      'organ',
      'chu',
      'co',
      'be',
      'hay',
      'nhat',
      'cover',
      'live',
      'audio',
      'lyrics',
      'lyric',
      'full',
      'ban',
      'ca',
    ]);

    const meaningfulTokens = tokens.filter((t) => t.length >= 2 && !NOISE_TOKENS.has(t));
    const strictTokens = meaningfulTokens.length > 0 ? meaningfulTokens : [...tokens];

    // Tầng ưu tiên 1 (AND chính xác): luôn lôi lên đầy đủ các bài khớp nguyên cụm HOẶC đủ mọi từ khóa chính (không bị LIMIT cắt mất)
    const strictParams: Array<string | number> = [];
    const strictWhere: string[] = [];
    if (category !== 'all') {
      strictParams.push(category);
      strictWhere.push(`category = $${strictParams.length}`);
    }

    const exactOrBranches: string[] = [];
    strictParams.push(`%${normalizedQuery}%`);
    exactOrBranches.push(`normalized_title LIKE $${strictParams.length}`);

    const compactQuery = normalizedQuery.replace(/\s+/g, '');
    if (compactQuery.length >= 4) {
      strictParams.push(`%${compactQuery}%`);
      exactOrBranches.push(`REPLACE(normalized_title, ' ', '') LIKE $${strictParams.length}`);
    }

    const andParts: string[] = [];
    for (const token of strictTokens.slice(0, 8)) {
      strictParams.push(`%${token}%`);
      andParts.push(`normalized_title LIKE $${strictParams.length}`);
    }
    if (andParts.length > 0) {
      exactOrBranches.push(`(${andParts.join(' AND ')})`);
    }

    strictWhere.push(`(${exactOrBranches.join(' OR ')})`);
    const strictSql = `SELECT * FROM songs WHERE ${strictWhere.join(' AND ')} ORDER BY view_count DESC LIMIT 250`;
    const strictRes = await this.pool.query<PostgresSongRow>(strictSql, strictParams);

    const candidateMap = new Map<string, Song>();
    for (const row of strictRes.rows) {
      const song = mapRowToSong(row);
      candidateMap.set(song.videoId, song);
    }

    // Tầng ưu tiên 2 (Mở rộng mềm cho gõ sai chính tả / thiếu từ): chỉ chạy khi tầng 1 < 40 bài và loại từ nhiễu (karaoke/beat/tone...)
    if (candidateMap.size < 40) {
      const broadTokens = (meaningfulTokens.length > 0 ? meaningfulTokens : [...tokens]).slice(0, 8);
      const broadParams: Array<string | number> = [];
      const broadWhere: string[] = [];
      if (category !== 'all') {
        broadParams.push(category);
        broadWhere.push(`category = $${broadParams.length}`);
      }

      const tokenClauses: string[] = [];
      for (const token of broadTokens) {
        broadParams.push(`%${token}%`);
        tokenClauses.push(`normalized_title LIKE $${broadParams.length}`);
        if (token.length >= 4) {
          broadParams.push(`%${token.slice(0, 3)}%`);
          tokenClauses.push(`normalized_title LIKE $${broadParams.length}`);
        }
      }

      if (tokenClauses.length > 0) {
        broadWhere.push(`(${tokenClauses.join(' OR ')})`);
        const broadSql = `SELECT * FROM songs WHERE ${broadWhere.join(' AND ')} ORDER BY view_count DESC LIMIT 300`;
        const broadRes = await this.pool.query<PostgresSongRow>(broadSql, broadParams);
        for (const row of broadRes.rows) {
          if (!candidateMap.has(row.video_id)) {
            candidateMap.set(row.video_id, mapRowToSong(row));
          }
        }
      }
    }

    return rankAndPaginateSongs(
      Array.from(candidateMap.values()),
      normalizedQuery,
      tokens,
      page,
      limit,
      category,
    );
  }

  async getSearchCache(cacheKey: string): Promise<SearchCacheEntry | null> {
    try {
      const result = await this.pool.query<PostgresCacheRow>(
        'SELECT cache_key, fetched_at FROM search_cache WHERE cache_key = $1',
        [cacheKey],
      );
      const row = result.rows[0];
      if (!row) return null;
      const rawFetchedAt = row.fetched_at as unknown;
      const fetchedAt =
        rawFetchedAt instanceof Date
          ? rawFetchedAt.getTime()
          : Number.isFinite(Number(rawFetchedAt))
            ? Number(rawFetchedAt)
            : Date.parse(String(rawFetchedAt));
      if (!Number.isFinite(fetchedAt)) return null;
      return {
        cacheKey: row.cache_key,
        fetchedAt,
      };
    } catch {
      return null;
    }
  }

  async setSearchCache(cacheKey: string, fetchedAt: number = Date.now()): Promise<void> {
    try {
      await this.pool.query(
        `INSERT INTO search_cache (cache_key, fetched_at)
         VALUES ($1, $2)
         ON CONFLICT (cache_key) DO UPDATE SET fetched_at = EXCLUDED.fetched_at`,
        [cacheKey, fetchedAt],
      );
    } catch (err) {
      console.warn('[Postgres] Không ghi được search_cache (bỏ qua an toàn):', err);
    }
  }
}
