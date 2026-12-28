import type { Category, Song, SongSource } from '@singdat/shared';

export type DatabaseEngine = 'sqlite' | 'postgres';

export interface SongUpsertInput {
  videoId: string;
  title: string;
  normalizedTitle: string;
  thumbnail: string;
  channel: string;
  category: Category;
  isFeatured?: boolean;
  viewCount?: number;
  source: SongSource;
}

export interface SongQueryResult {
  items: Song[];
  total: number;
}

export interface SearchCacheEntry {
  cacheKey: string;
  fetchedAt: number;
}

export interface DatabaseAdapter {
  readonly engine: DatabaseEngine;
  init(): Promise<void>;
  close(): Promise<void>;
  getSongCount(): Promise<number>;
  upsertSongs(songs: readonly SongUpsertInput[]): Promise<number>;
  getRecommendedSongs(
    category: Category,
    page: number,
    limit: number,
  ): Promise<SongQueryResult>;
  searchLocalSongs(
    normalizedQuery: string,
    tokens: readonly string[],
    category: Category,
    page: number,
    limit: number,
  ): Promise<SongQueryResult>;
  getSearchCache(cacheKey: string): Promise<SearchCacheEntry | null>;
  setSearchCache(cacheKey: string, fetchedAt?: number): Promise<void>;
}
