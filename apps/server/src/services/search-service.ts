import yts from 'yt-search';
import {
  normalizeVietnamese,
  tokenizeVietnamese,
  type Category,
  type PaginatedSongsResponse,
  type SearchSongsResponse,
  type SearchSuggestionItem,
  type SearchSuggestionsResponse,
  type YoutubeSearchResponse,
} from '@singdat/shared';
import { env } from '../config/env.js';
import type { DatabaseAdapter, SongUpsertInput } from '../db/index.js';
import {
  isCleanSuggestionForCategory,
  isValidSongForCategory,
  parseIso8601DurationSeconds,
} from './karaoke-filter.js';

const CACHE_TTL_MS = env.searchCacheTtlDays * 24 * 60 * 60 * 1000;
const SUGGESTION_CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_SUGGESTION_CACHE_ENTRIES = 500;

interface YouTubeSearchApiItem {
  id?: { videoId?: string };
  snippet?: {
    title?: string;
    channelTitle?: string;
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
}

interface YouTubeSearchApiResponse {
  items?: YouTubeSearchApiItem[];
  error?: {
    code?: number;
    message?: string;
    errors?: Array<{ reason?: string }>;
  };
}

interface YouTubeVideoDetailItem {
  id?: string;
  contentDetails?: {
    duration?: string;
  };
  status?: {
    embeddable?: boolean;
  };
  statistics?: {
    viewCount?: string;
  };
}

interface YouTubeVideoDetailResponse {
  items?: YouTubeVideoDetailItem[];
}

/**
 * Nối hậu tố chuẩn theo 5 tab thể loại để YouTube trả đúng beat karaoke,
 * tránh nối trùng nếu người dùng đã gõ sẵn từ khóa đó.
 */
export function buildCategoryYoutubeQuery(rawQuery: string, category: Category): string {
  const cleaned = rawQuery.trim();
  if (!cleaned) return '';
  if (category === 'all') return cleaned;

  const normalized = normalizeVietnamese(cleaned);
  const suffixMap: Record<Exclude<Category, 'all'>, string> = {
    karaoke: 'karaoke',
    remix: 'karaoke remix',
    vinahouse: 'karaoke vinahouse',
    dj: 'karaoke dj',
  };

  const targetSuffix = suffixMap[category];
  const suffixWords = targetSuffix.split(' ');
  const missingWords = suffixWords.filter((word) => !normalized.includes(word));

  if (missingWords.length === 0) {
    return cleaned;
  }
  return `${cleaned} ${missingWords.join(' ')}`;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

export class SearchService {
  private readonly suggestionCache = new Map<
    string,
    { items: SearchSuggestionItem[]; expiresAt: number }
  >();

  constructor(private readonly db: DatabaseAdapter) {}

  /**
   * Gợi ý tên bài hát / từ khóa tìm kiếm tức thì (0 quota YouTube API):
   * - Kết hợp gợi ý từ kho DB nội bộ + YouTube Autocomplete tiếng Việt (suggestqueries).
   * - Cache RAM 10 phút để gõ tới đâu hiện tới đó cực mượt.
   */
  async getSuggestions(
    rawQuery: string,
    category: Category,
  ): Promise<SearchSuggestionsResponse> {
    const trimmed = rawQuery.trim();
    const normalized = normalizeVietnamese(trimmed);

    if (!normalized) {
      return { query: trimmed, category, suggestions: [] };
    }

    const cacheKey = `${category}:${normalized}`;
    const now = Date.now();
    const cached = this.suggestionCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return { query: trimmed, category, suggestions: cached.items };
    }

    const tokens = tokenizeVietnamese(trimmed);
    const effectiveSuggestQuery = buildCategoryYoutubeQuery(trimmed, category);
    const isSingleCompactWord = tokens.length === 1 && normalized.length >= 4;

    const [localRes, ytSuggestions, plainSuggestions] = await Promise.all([
      this.db.searchLocalSongs(normalized, tokens, category, 1, 6),
      this.fetchYoutubeAutocomplete(effectiveSuggestQuery),
      isSingleCompactWord && effectiveSuggestQuery !== trimmed
        ? this.fetchYoutubeAutocomplete(trimmed)
        : Promise.resolve<string[]>([]),
    ]);

    const seen = new Set<string>();
    const items: SearchSuggestionItem[] = [];

    const pushUnique = (text: string, source: 'local' | 'youtube') => {
      const cleaned = text.trim();
      const norm = normalizeVietnamese(cleaned);
      if (!cleaned || !norm || seen.has(norm)) return;
      seen.add(norm);
      items.push({ text: cleaned, source });
    };

    // Nếu viết liền không cách (VD: "matnai", "chanai") và kho DB có bài khớp -> đưa lên đầu để gợi ý chuẩn tên bài có dấu cách
    if (isSingleCompactWord) {
      for (const song of localRes.items) {
        if (!isValidSongForCategory({ title: song.title, channel: song.channel, category })) {
          continue;
        }
        pushUnique(song.title, 'local');
        if (items.length >= 5) break;
      }
    }

    // Gợi ý từ YouTube Autocomplete đã lọc sạch từ khóa MV/Lyrics/Live rác
    for (const suggestion of [...ytSuggestions, ...plainSuggestions]) {
      if (!isCleanSuggestionForCategory(suggestion, category)) continue;
      pushUnique(suggestion, 'youtube');
      if (items.length >= 8) break;
    }

    // Bổ sung tên bài khớp sẵn trong kho DB nội bộ (đúng thể loại karaoke)
    for (const song of localRes.items) {
      if (!isValidSongForCategory({ title: song.title, channel: song.channel, category })) {
        continue;
      }
      pushUnique(song.title, 'local');
      if (items.length >= 10) break;
    }

    if (this.suggestionCache.size >= MAX_SUGGESTION_CACHE_ENTRIES) {
      const firstKey = this.suggestionCache.keys().next().value;
      if (firstKey) this.suggestionCache.delete(firstKey);
    }
    this.suggestionCache.set(cacheKey, {
      items,
      expiresAt: now + SUGGESTION_CACHE_TTL_MS,
    });

    return {
      query: trimmed,
      category,
      suggestions: items,
    };
  }

  private async fetchYoutubeAutocomplete(query: string): Promise<string[]> {
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&gl=vn&q=${encodeURIComponent(
        query,
      )}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(2500) });
      if (!res.ok) return [];
      const data = (await res.json()) as unknown;
      if (!Array.isArray(data) || !Array.isArray(data[1])) return [];
      return (data[1] as unknown[]).filter(
        (item): item is string => typeof item === 'string' && item.trim().length > 0,
      );
    } catch {
      return [];
    }
  }

  async getRecommended(
    category: Category,
    page: number,
    limit: number,
  ): Promise<PaginatedSongsResponse> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const { items, total } = await this.db.getRecommendedSongs(
      category,
      safePage,
      safeLimit,
    );

    return {
      items,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      page: safePage,
      limit: safeLimit,
      category,
    };
  }

  /**
   * Tầng 1 (0 quota, < 50ms): Tìm trực tiếp trong DB nội bộ theo chuỗi không dấu.
   */
  async searchLocal(
    rawQuery: string,
    category: Category,
    page: number,
    limit: number,
  ): Promise<SearchSongsResponse> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const trimmedQuery = rawQuery.trim();
    const normalizedQuery = normalizeVietnamese(trimmedQuery);
    const tokens = tokenizeVietnamese(trimmedQuery);

    const { items, total } = await this.db.searchLocalSongs(
      normalizedQuery,
      tokens,
      category,
      safePage,
      safeLimit,
    );

    return {
      items,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      page: safePage,
      limit: safeLimit,
      category,
      query: trimmedQuery,
      normalizedQuery,
      canFetchMoreFromYoutube: total < 6 && trimmedQuery.length >= 3,
    };
  }

  /**
   * Tầng 2 (Read-through Cache 14 ngày):
   * - Còn hạn cache -> trả thẳng từ DB (0 quota).
   * - Hết hạn hoặc chưa có -> gọi YouTube Data API v3 (maxResults=50, embeddable)
   *   hoặc tự động fallback sang yt-search miễn phí khi thiếu key / 403 quotaExceeded.
   */
  async searchYoutube(
    rawQuery: string,
    category: Category,
    page: number = 1,
    limit: number = 6,
  ): Promise<YoutubeSearchResponse> {
    const safePage = Math.max(1, page);
    const safeLimit = Math.min(50, Math.max(1, limit));
    const trimmedQuery = rawQuery.trim();
    const normalizedQuery = normalizeVietnamese(trimmedQuery);
    const tokens = tokenizeVietnamese(trimmedQuery);
    const effectiveQuery = buildCategoryYoutubeQuery(trimmedQuery, category);

    if (!normalizedQuery) {
      const rec = await this.getRecommended(category, safePage, safeLimit);
      return {
        ...rec,
        query: trimmedQuery,
        normalizedQuery,
        effectiveQuery,
        fromCache: true,
        usedFallback: false,
        addedCount: 0,
      };
    }

    const cacheKey = `${category}:${normalizedQuery}`;
    const existingCache = await this.db.getSearchCache(cacheKey);
    const now = Date.now();

    if (existingCache && now - existingCache.fetchedAt < CACHE_TTL_MS) {
      const local = await this.db.searchLocalSongs(
        normalizedQuery,
        tokens,
        category,
        safePage,
        safeLimit,
      );
      return {
        items: local.items,
        total: local.total,
        totalPages: Math.max(1, Math.ceil(local.total / safeLimit)),
        page: safePage,
        limit: safeLimit,
        category,
        query: trimmedQuery,
        normalizedQuery,
        effectiveQuery,
        fromCache: true,
        usedFallback: false,
        addedCount: 0,
      };
    }

    let fetchedSongs: SongUpsertInput[] = [];
    let usedFallback = false;

    if (env.youtubeApiKey) {
      try {
        fetchedSongs = await this.fetchFromYoutubeDataApi(
          effectiveQuery,
          category,
          env.youtubeApiKey,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        console.warn(
          `[SingDat Search] YouTube Data API v3 lỗi (${message}) -> Tự chuyển sang fallback yt-search.`,
        );
        usedFallback = true;
      }
    } else {
      usedFallback = true;
    }

    if (usedFallback) {
      fetchedSongs = await this.fetchFromYtSearchFallback(
        effectiveQuery,
        category,
      );
    }

    const addedCount =
      fetchedSongs.length > 0 ? await this.db.upsertSongs(fetchedSongs) : 0;

    // Chỉ ghi cache khi có kết quả để tránh đóng băng lỗi mạng tạm thời
    if (fetchedSongs.length > 0) {
      await this.db.setSearchCache(cacheKey, now);
    }

    const localAfterFetch = await this.db.searchLocalSongs(
      normalizedQuery,
      tokens,
      category,
      safePage,
      safeLimit,
    );

    return {
      items: localAfterFetch.items,
      total: localAfterFetch.total,
      totalPages: Math.max(1, Math.ceil(localAfterFetch.total / safeLimit)),
      page: safePage,
      limit: safeLimit,
      category,
      query: trimmedQuery,
      normalizedQuery,
      effectiveQuery,
      fromCache: false,
      usedFallback,
      addedCount,
    };
  }

  private async fetchFromYoutubeDataApi(
    effectiveQuery: string,
    category: Category,
    apiKey: string,
  ): Promise<SongUpsertInput[]> {
    const url = new URL('https://www.googleapis.com/youtube/v3/search');
    url.searchParams.set('part', 'snippet');
    url.searchParams.set('type', 'video');
    url.searchParams.set('videoEmbeddable', 'true');
    url.searchParams.set('maxResults', '50');
    url.searchParams.set('relevanceLanguage', 'vi');
    url.searchParams.set('regionCode', 'VN');
    url.searchParams.set('q', effectiveQuery);
    url.searchParams.set('key', apiKey);

    const response = await fetch(url.toString(), {
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json()) as YouTubeSearchApiResponse;

    if (!response.ok || data.error) {
      const reason = data.error?.errors?.[0]?.reason || '';
      if (response.status === 403 || reason === 'quotaExceeded') {
        throw new Error(`403 quotaExceeded: ${data.error?.message || 'Hết hạn mức YouTube API'}`);
      }
      throw new Error(data.error?.message || `HTTP ${response.status}`);
    }

    const rawCandidates: Array<{
      videoId: string;
      title: string;
      thumbnail: string;
      channel: string;
    }> = [];

    for (const item of data.items ?? []) {
      const videoId = item.id?.videoId?.trim() || '';
      const rawTitle = item.snippet?.title?.trim() || '';
      if (!videoId || videoId.length !== 11 || !rawTitle) continue;

      const title = decodeHtmlEntities(rawTitle);
      const thumbnail =
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
      const channel = decodeHtmlEntities(
        item.snippet?.channelTitle?.trim() || 'YouTube Karaoke',
      );

      // Lọc sơ bộ tiêu đề ngay trước khi kiểm tra thời lượng
      if (!isValidSongForCategory({ title, channel, category })) {
        continue;
      }

      rawCandidates.push({ videoId, title, thumbnail, channel });
    }

    if (rawCandidates.length === 0) {
      return [];
    }

    // Gọi videos.list (chỉ tốn 1 quota cho cả 50 video) để lấy thời lượng thật & quyền nhúng IFrame -> loại 100% Shorts < 90s
    const detailsMap = await this.fetchYoutubeVideoDetails(
      rawCandidates.map((c) => c.videoId),
      apiKey,
    );

    const songs: SongUpsertInput[] = [];
    for (const candidate of rawCandidates) {
      const detail = detailsMap.get(candidate.videoId);
      if (detail) {
        if (!detail.embeddable) continue;
        if (
          !isValidSongForCategory({
            title: candidate.title,
            channel: candidate.channel,
            category,
            durationSeconds: detail.durationSeconds,
          })
        ) {
          continue;
        }
      }

      songs.push({
        videoId: candidate.videoId,
        title: candidate.title,
        normalizedTitle: normalizeVietnamese(candidate.title),
        thumbnail: candidate.thumbnail,
        channel: candidate.channel,
        category,
        isFeatured: false,
        viewCount: detail?.viewCount ?? 0,
        source: 'youtube_api',
      });
    }

    return songs;
  }

  private async fetchYoutubeVideoDetails(
    videoIds: readonly string[],
    apiKey: string,
  ): Promise<
    Map<string, { durationSeconds: number; embeddable: boolean; viewCount: number }>
  > {
    const resultMap = new Map<
      string,
      { durationSeconds: number; embeddable: boolean; viewCount: number }
    >();
    if (videoIds.length === 0) return resultMap;

    try {
      const url = new URL('https://www.googleapis.com/youtube/v3/videos');
      url.searchParams.set('part', 'contentDetails,status,statistics');
      url.searchParams.set('id', videoIds.slice(0, 50).join(','));
      url.searchParams.set('key', apiKey);

      const res = await fetch(url.toString(), {
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return resultMap;

      const data = (await res.json()) as YouTubeVideoDetailResponse;
      for (const item of data.items ?? []) {
        if (!item.id) continue;
        resultMap.set(item.id, {
          durationSeconds: parseIso8601DurationSeconds(
            item.contentDetails?.duration,
          ),
          embeddable: item.status?.embeddable !== false,
          viewCount: Number(item.statistics?.viewCount ?? 0) || 0,
        });
      }
    } catch {
      // Nếu lỗi mạng phụ -> giữ kết quả đã lọc theo tiêu đề
    }

    return resultMap;
  }

  private async fetchFromYtSearchFallback(
    effectiveQuery: string,
    category: Category,
  ): Promise<SongUpsertInput[]> {
    const result = await yts(effectiveQuery);
    const videos = result.videos ?? [];
    const songs: SongUpsertInput[] = [];

    for (const video of videos.slice(0, 40)) {
      const videoId = video.videoId?.trim() || '';
      const title = video.title?.trim() || '';
      const channel = video.author?.name?.trim() || 'YouTube Karaoke';
      if (!videoId || videoId.length !== 11 || !title) continue;

      if (
        !isValidSongForCategory({
          title,
          channel,
          category,
          durationSeconds: video.seconds,
        })
      ) {
        continue;
      }

      songs.push({
        videoId,
        title,
        normalizedTitle: normalizeVietnamese(title),
        thumbnail:
          video.thumbnail || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
        channel,
        category,
        isFeatured: false,
        viewCount: Number(video.views ?? 0) || 0,
        source: 'fallback',
      });
    }

    return songs;
  }
}
