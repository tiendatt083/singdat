import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Category, Song, SongSource } from '@singdat/shared';
import { rankAndPaginateSongs } from './ranking.js';
import type {
  DatabaseAdapter,
  SearchCacheEntry,
  SongQueryResult,
  SongUpsertInput,
} from './types.js';

interface SqliteSongRow {
  id: string;
  video_id: string;
  title: string;
  normalized_title: string;
  thumbnail: string;
  channel: string;
  category: string;
  is_featured: number;
  view_count: number;
  source: string;
  created_at: string;
}

interface SqliteCacheRow {
  cache_key: string;
  fetched_at: number;
}

function mapRowToSong(row: SqliteSongRow): Song {
  return {
    id: row.id,
    videoId: row.video_id,
    title: row.title,
    normalizedTitle: row.normalized_title,
    thumbnail: row.thumbnail,
    channel: row.channel,
    category: row.category as Category,
    isFeatured: row.is_featured === 1,
    viewCount: Number(row.view_count ?? 0),
    source: row.source as SongSource,
    createdAt: row.created_at,
  };
}

export class SqliteDatabaseAdapter implements DatabaseAdapter {
  readonly engine = 'sqlite' as const;
  private db: DatabaseSync | null = null;

  constructor(private readonly filePath: string) {}

  async init(): Promise<void> {
    if (this.filePath !== ':memory:') {
      mkdirSync(path.dirname(this.filePath), { recursive: true });
    }

    this.db = new DatabaseSync(this.filePath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA synchronous = NORMAL;');

    this.db.exec(`
      CREATE TABLE IF NOT EXISTS songs (
        id TEXT PRIMARY KEY,
        video_id TEXT NOT NULL UNIQUE,
        title TEXT NOT NULL,
        normalized_title TEXT NOT NULL,
        thumbnail TEXT NOT NULL,
        channel TEXT NOT NULL,
        category TEXT NOT NULL,
        is_featured INTEGER NOT NULL DEFAULT 0,
        view_count INTEGER NOT NULL DEFAULT 0,
        source TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_songs_category ON songs(category);
      CREATE INDEX IF NOT EXISTS idx_songs_normalized_title ON songs(normalized_title);
      CREATE INDEX IF NOT EXISTS idx_songs_featured ON songs(is_featured, created_at);

      CREATE TABLE IF NOT EXISTS search_cache (
        cache_key TEXT PRIMARY KEY,
        fetched_at INTEGER NOT NULL
      );
    `);

    // Tự động nâng cấp DB cũ đã tạo trước đó chưa có cột view_count
    const columns = this.db
      .prepare('PRAGMA table_info(songs)')
      .all() as Array<{ name: string }>;
    if (!columns.some((col) => col.name === 'view_count')) {
      this.db.exec(
        'ALTER TABLE songs ADD COLUMN view_count INTEGER NOT NULL DEFAULT 0;',
      );
    }
    this.db.exec(
      'CREATE INDEX IF NOT EXISTS idx_songs_views ON songs(view_count DESC);',
    );
  }

  private getDb(): DatabaseSync {
    if (!this.db) {
      throw new Error('SQLite database chưa được khởi tạo.');
    }
    return this.db;
  }

  async close(): Promise<void> {
    if (this.db) {
      this.db.close();
      this.db = null;
    }
  }

  async getSongCount(): Promise<number> {
    const row = this.getDb()
      .prepare('SELECT COUNT(*) as count FROM songs')
      .get() as { count: number } | undefined;
    return Number(row?.count ?? 0);
  }

  async upsertSongs(songs: readonly SongUpsertInput[]): Promise<number> {
    if (songs.length === 0) return 0;

    const db = this.getDb();
    const stmt = db.prepare(`
      INSERT INTO songs (
        id, video_id, title, normalized_title, thumbnail, channel, category, is_featured, view_count, source, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(video_id) DO UPDATE SET
        title = excluded.title,
        normalized_title = excluded.normalized_title,
        thumbnail = excluded.thumbnail,
        channel = excluded.channel,
        view_count = MAX(songs.view_count, excluded.view_count),
        is_featured = CASE WHEN songs.is_featured = 1 THEN 1 ELSE excluded.is_featured END
    `);

    const nowIso = new Date().toISOString();
    let affected = 0;

    db.exec('BEGIN');
    try {
      for (const song of songs) {
        const result = stmt.run(
          song.videoId,
          song.videoId,
          song.title,
          song.normalizedTitle,
          song.thumbnail,
          song.channel,
          song.category,
          song.isFeatured ? 1 : 0,
          Math.max(0, Math.floor(song.viewCount ?? 0)),
          song.source,
          nowIso,
        );
        if (result.changes > 0) {
          affected += 1;
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return affected;
  }

  async getRecommendedSongs(
    category: Category,
    page: number,
    limit: number,
  ): Promise<SongQueryResult> {
    const db = this.getDb();
    const offset = (page - 1) * limit;

    if (category === 'all') {
      const countRow = db
        .prepare('SELECT COUNT(*) as count FROM songs')
        .get() as { count: number };
      const rows = db
        .prepare(
          `SELECT * FROM songs
           ORDER BY is_featured DESC, view_count DESC, created_at DESC
           LIMIT ? OFFSET ?`,
        )
        .all(limit, offset) as unknown as SqliteSongRow[];

      return {
        items: rows.map(mapRowToSong),
        total: Number(countRow.count),
      };
    }

    const countRow = db
      .prepare('SELECT COUNT(*) as count FROM songs WHERE category = ?')
      .get(category) as { count: number };

    const rows = db
      .prepare(
        `SELECT * FROM songs
         WHERE category = ?
         ORDER BY is_featured DESC, view_count DESC, created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(category, limit, offset) as unknown as SqliteSongRow[];

    return {
      items: rows.map(mapRowToSong),
      total: Number(countRow.count),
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

    const db = this.getDb();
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

    // Tầng 1: Khớp nguyên cụm hoặc đủ toàn bộ từ khóa chính (AND)
    const strictParams: Array<string | number> = [];
    const strictWhere: string[] = [];
    if (category !== 'all') {
      strictWhere.push('category = ?');
      strictParams.push(category);
    }

    const exactOrBranches: string[] = ['normalized_title LIKE ?'];
    strictParams.push(`%${normalizedQuery}%`);

    const compactQuery = normalizedQuery.replace(/\s+/g, '');
    if (compactQuery.length >= 4) {
      exactOrBranches.push("REPLACE(normalized_title, ' ', '') LIKE ?");
      strictParams.push(`%${compactQuery}%`);
    }

    const andParts: string[] = [];
    for (const token of strictTokens.slice(0, 8)) {
      andParts.push('normalized_title LIKE ?');
      strictParams.push(`%${token}%`);
    }
    if (andParts.length > 0) {
      exactOrBranches.push(`(${andParts.join(' AND ')})`);
    }

    strictWhere.push(`(${exactOrBranches.join(' OR ')})`);
    const strictRows = db
      .prepare(
        `SELECT * FROM songs WHERE ${strictWhere.join(' AND ')} ORDER BY view_count DESC LIMIT 250`,
      )
      .all(...strictParams) as unknown as SqliteSongRow[];

    const candidateMap = new Map<string, Song>();
    for (const row of strictRows) {
      const song = mapRowToSong(row);
      candidateMap.set(song.videoId, song);
    }

    // Tầng 2: Mở rộng mềm bằng từ khóa có nghĩa nếu tầng 1 < 40 bài
    if (candidateMap.size < 40) {
      const broadTokens = (meaningfulTokens.length > 0 ? meaningfulTokens : [...tokens]).slice(0, 8);
      const broadParams: Array<string | number> = [];
      const broadWhere: string[] = [];
      if (category !== 'all') {
        broadWhere.push('category = ?');
        broadParams.push(category);
      }

      const tokenClauses: string[] = [];
      for (const token of broadTokens) {
        tokenClauses.push('normalized_title LIKE ?');
        broadParams.push(`%${token}%`);
        if (token.length >= 4) {
          tokenClauses.push('normalized_title LIKE ?');
          broadParams.push(`%${token.slice(0, 3)}%`);
        }
      }

      if (tokenClauses.length > 0) {
        broadWhere.push(`(${tokenClauses.join(' OR ')})`);
        const broadRows = db
          .prepare(
            `SELECT * FROM songs WHERE ${broadWhere.join(' AND ')} ORDER BY view_count DESC LIMIT 300`,
          )
          .all(...broadParams) as unknown as SqliteSongRow[];
        for (const row of broadRows) {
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
    const row = this.getDb()
      .prepare('SELECT cache_key, fetched_at FROM search_cache WHERE cache_key = ?')
      .get(cacheKey) as SqliteCacheRow | undefined;

    if (!row) return null;
    return {
      cacheKey: row.cache_key,
      fetchedAt: Number(row.fetched_at),
    };
  }

  async setSearchCache(cacheKey: string, fetchedAt: number = Date.now()): Promise<void> {
    this.getDb()
      .prepare(
        `INSERT INTO search_cache (cache_key, fetched_at)
         VALUES (?, ?)
         ON CONFLICT(cache_key) DO UPDATE SET fetched_at = excluded.fetched_at`,
      )
      .run(cacheKey, fetchedAt);
  }
}
