import yts from 'yt-search';
import {
  normalizeVietnamese,
  tokenizeVietnamese,
  type Category,
  type PaginatedSongsResponse,
  type SearchSongsResponse,
  type SearchSuggestionItem,
  type SearchSuggestionsResponse,
  type Song,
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

const CORE_QUERY_STOP_WORDS = new Set([
  'karaoke',
  'beat',
  'tone',
  'nam',
  'nu',
  'nhac',
  'song',
  'songca',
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
  'ban',
  'full',
  'hay',
  'nhat',
  'remix',
  'vinahouse',
  'dj',
  'lyrics',
  'lyric',
  'cover',
  'audio',
  'ktv',
]);

/**
 * Rút gọn tiêu đề dài có tên kênh/metadata (VD: "Karaoke Vùng Lá Me Bay Như Quỳnh - Nhạc Sống Tone Nữ | Hoài Phong Organ")
 * thành tên bài hát + ca sĩ cốt lõi ("vung la me bay nhu quynh") để tìm trên YouTube ra hàng chục bản karaoke tương tự.
 */
export function extractCoreSongQuery(rawQuery: string): string {
  const cleaned = rawQuery.trim();
  if (!cleaned) return '';

  // Bỏ phần tên kênh/phụ lục sau dấu | hoặc // hoặc ngoặc [] ()
  const withoutBrackets = cleaned
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\([^)]*\)/g, ' ');

  const pipeParts = withoutBrackets
    .split(/[|•/]+/)
    .map((part) => part.trim())
    .filter((part) => {
      const norm = normalizeVietnamese(part);
      if (!norm) return false;
      const words = norm.split(' ').filter(Boolean);
      // Bỏ đoạn chỉ toàn từ khóa kỹ thuật (VD: "Karaoke", "Beat Tone Nam", "Hoài Phong Organ")
      if (words.includes('organ') || words.includes('channel') || words.includes('official')) {
        return false;
      }
      return words.some((w) => !CORE_QUERY_STOP_WORDS.has(w));
    });

  const primaryChunk = pipeParts[0] ?? withoutBrackets;
  const normalizedWords = tokenizeVietnamese(primaryChunk).filter(
    (w) => !CORE_QUERY_STOP_WORDS.has(w),
  );

  // Giới hạn 6 từ cốt lõi nhất (tên bài + ca sĩ) để YouTube trả rộng tất cả các phiên bản Tone Nam/Nữ/Beat gốc
  if (normalizedWords.length >= 2) {
    return normalizedWords.slice(0, 6).join(' ');
  }

  return normalizeVietnamese(cleaned) || cleaned;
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
    const lowerQuery = trimmed.toLowerCase();
    const prefixSuggestQuery =
      category === 'all'
        ? lowerQuery
        : category === 'karaoke'
          ? lowerQuery.includes('karaoke')
            ? lowerQuery
            : `karaoke ${lowerQuery}`
          : buildCategoryYoutubeQuery(lowerQuery, category);

    const [localRes, prefixSuggestions, plainSuggestions] = await Promise.all([
      this.db.searchLocalSongs(normalized, tokens, category, 1, 6),
      this.fetchYoutubeAutocomplete(prefixSuggestQuery),
      prefixSuggestQuery !== lowerQuery
        ? this.fetchYoutubeAutocomplete(lowerQuery)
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

    // Ưu tiên 1: Gợi ý tìm kiếm trực tiếp từ YouTube Autocomplete (tối đa 8 dòng sạch, chuẩn YouTube)
    for (const suggestion of [...prefixSuggestions, ...plainSuggestions]) {
      if (!isCleanSuggestionForCategory(suggestion, category)) continue;
      pushUnique(suggestion, 'youtube');
      if (items.length >= 8) break;
    }

    // Ưu tiên 2 (phụ): Bổ sung tối đa 2 bài khớp sẵn trong kho DB nội bộ
    let localAdded = 0;
    for (const song of localRes.items) {
      if (!isValidSongForCategory({ title: song.title, channel: song.channel, category })) {
        continue;
      }
      const before = items.length;
      pushUnique(song.title, 'local');
      if (items.length > before) {
        localAdded += 1;
      }
      if (localAdded >= 2 || items.length >= 10) break;
    }

    if (items.some((it) => it.source === 'youtube')) {
      if (this.suggestionCache.size >= MAX_SUGGESTION_CACHE_ENTRIES) {
        const firstKey = this.suggestionCache.keys().next().value;
        if (firstKey) this.suggestionCache.delete(firstKey);
      }
      this.suggestionCache.set(cacheKey, {
        items,
        expiresAt: now + SUGGESTION_CACHE_TTL_MS,
      });
    }

    return {
      query: trimmed,
      category,
      suggestions: items,
    };
  }

  private async fetchYoutubeAutocomplete(query: string): Promise<string[]> {
    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.8',
    };

    // 1. Đầu mối chính thức YouTube Autocomplete (clients1.google.com?client=youtube&ds=yt)
    try {
      const ytUrl = `https://clients1.google.com/complete/search?client=youtube&ds=yt&hl=vi&gl=vn&q=${encodeURIComponent(
        query,
      )}`;
      const res = await fetch(ytUrl, {
        headers,
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const rawText = await res.text();
        const startIdx = rawText.indexOf('(');
        const endIdx = rawText.lastIndexOf(')');
        if (startIdx !== -1 && endIdx > startIdx) {
          const parsed = JSON.parse(rawText.slice(startIdx + 1, endIdx)) as unknown;
          if (Array.isArray(parsed) && Array.isArray(parsed[1])) {
            const list = (parsed[1] as unknown[])
              .map((entry) =>
                Array.isArray(entry) && typeof entry[0] === 'string'
                  ? entry[0].trim()
                  : typeof entry === 'string'
                    ? entry.trim()
                    : '',
              )
              .filter(Boolean);
            if (list.length > 0) return list;
          }
        }
      }
    } catch {
      // Thử sang đầu mối dự phòng bên dưới
    }

    // 2. Đầu mối dự phòng suggestqueries.google.com (JSON chuẩn)
    try {
      const url = `https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&gl=vn&q=${encodeURIComponent(
        query,
      )}`;
      const res = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(3500),
      });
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
      canFetchMoreFromYoutube: total < 12 && trimmedQuery.length >= 2,
    };
  }

  /**
   * Tầng 2 (YouTube-first + Read-through Cache 14 ngày):
   * - Tự rút gọn từ khóa cốt lõi nếu người dùng chọn tên bài dài có tên kênh/metadata (VD: "| Hoài Phong Organ")
   *   để YouTube luôn trả về 20–45 phiên bản karaoke tương tự (Tone Nam, Tone Nữ, Beat Gốc, Nhạc Sống...).
   * - Luôn giữ bài khớp chính xác ở vị trí #1 + gộp đầy đủ video YouTube tương tự ngay bên cạnh, không bao giờ để lẻ 1 bài.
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

    const coreQuery = extractCoreSongQuery(trimmedQuery) || trimmedQuery;
    const coreNormalized = normalizeVietnamese(coreQuery) || normalizedQuery;
    const coreTokens = tokenizeVietnamese(coreNormalized);
    const effectiveQuery = buildCategoryYoutubeQuery(coreQuery, category);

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

    const cacheKey = `${category}:${coreNormalized}`;
    const existingCache = await this.db.getSearchCache(cacheKey);
    const now = Date.now();

    // Helper gộp kết quả: bài khớp chính xác -> bài khớp lõi trong DB -> toàn bộ video YouTube mới tải
    const buildMergedPage = async (
      freshYoutubeSongs: readonly SongUpsertInput[],
    ): Promise<{ items: Song[]; total: number }> => {
      const [exactLocal, coreLocal] = await Promise.all([
        this.db.searchLocalSongs(normalizedQuery, tokens, category, 1, 30),
        coreNormalized !== normalizedQuery
          ? this.db.searchLocalSongs(coreNormalized, coreTokens, category, 1, 60)
          : Promise.resolve({ items: [] as Song[], total: 0 }),
      ]);

      const merged: Song[] = [];
      const seen = new Set<string>();
      const pushSong = (song: Song) => {
        if (seen.has(song.videoId)) return;
        seen.add(song.videoId);
        merged.push(song);
      };

      // 1. Bài khớp đúng tiêu đề người dùng chọn đứng đầu tiên
      for (const s of exactLocal.items) pushSong(s);
      // 2. Các bản karaoke tương tự trong DB (theo tên bài cốt lõi)
      for (const s of coreLocal.items) pushSong(s);
      // 3. Toàn bộ video YouTube vừa tìm được (sắp theo lượt xem cao xuống thấp)
      const nowIso = new Date().toISOString();
      const sortedFresh = [...freshYoutubeSongs].sort(
        (a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0),
      );
      for (const f of sortedFresh) {
        if (seen.has(f.videoId)) continue;
        pushSong({
          id: f.videoId,
          videoId: f.videoId,
          title: f.title,
          normalizedTitle: f.normalizedTitle,
          thumbnail: f.thumbnail,
          channel: f.channel,
          category: f.category,
          isFeatured: Boolean(f.isFeatured),
          viewCount: f.viewCount ?? 0,
          source: f.source,
          createdAt: nowIso,
        });
      }

      const total = merged.length;
      const offset = (safePage - 1) * safeLimit;
      return {
        items: merged.slice(offset, offset + safeLimit),
        total,
      };
    };

    if (existingCache && now - existingCache.fetchedAt < CACHE_TTL_MS) {
      const mergedCached = await buildMergedPage([]);
      if (mergedCached.total >= 6) {
        return {
          items: mergedCached.items,
          total: mergedCached.total,
          totalPages: Math.max(1, Math.ceil(mergedCached.total / safeLimit)),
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

    if (usedFallback || fetchedSongs.length === 0) {
      try {
        const fallbackSongs = await this.fetchFromYtSearchFallback(
          effectiveQuery,
          category,
        );
        if (fallbackSongs.length > 0) {
          fetchedSongs = fallbackSongs;
          usedFallback = true;
        }
      } catch (err) {
        console.warn('[SingDat Search] Fallback yt-search lỗi:', err);
      }
    }

    const addedCount =
      fetchedSongs.length > 0 ? await this.db.upsertSongs(fetchedSongs) : 0;

    // Chỉ ghi cache khi có kết quả để tránh đóng băng lỗi mạng tạm thời
    if (fetchedSongs.length > 0) {
      await this.db.setSearchCache(cacheKey, now);
    }

    const mergedAfterFetch = await buildMergedPage(fetchedSongs);

    return {
      items: mergedAfterFetch.items,
      total: mergedAfterFetch.total,
      totalPages: Math.max(1, Math.ceil(mergedAfterFetch.total / safeLimit)),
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
