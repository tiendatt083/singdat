import {
  matchesVietnameseQuery,
  normalizeVietnamese,
  type Category,
  type PaginatedSongsResponse,
  type SearchSongsResponse,
  type SearchSuggestionsResponse,
  type Song,
  type YoutubeSearchResponse,
} from '@singdat/shared';
import { getServerBaseUrl } from './tvSocketBridge';

const OFFLINE_FALLBACK_SONGS: Song[] = [
  {
    id: 'zQC-LZySxzs',
    videoId: 'zQC-LZySxzs',
    title: 'KARAOKE | CHÂN ÁI - ORANGE x KHÓI x CHÂU ĐĂNG KHOA',
    normalizedTitle: normalizeVietnamese(
      'KARAOKE | CHÂN ÁI - ORANGE x KHÓI x CHÂU ĐĂNG KHOA',
    ),
    thumbnail: 'https://i.ytimg.com/vi/zQC-LZySxzs/hq720.jpg',
    channel: 'Superbrothers',
    category: 'karaoke',
    isFeatured: true,
    viewCount: 15000000,
    source: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'iIsfYYw4b2A',
    videoId: 'iIsfYYw4b2A',
    title: 'TĂNG DUY TÂN - CẮT ĐÔI NỖI SẦU | OFFICIAL KARAOKE BẢN CHUẨN',
    normalizedTitle: normalizeVietnamese(
      'TĂNG DUY TÂN - CẮT ĐÔI NỖI SẦU | OFFICIAL KARAOKE BẢN CHUẨN',
    ),
    thumbnail: 'https://i.ytimg.com/vi/iIsfYYw4b2A/hq720.jpg',
    channel: 'Big Arts Entertainment',
    category: 'karaoke',
    isFeatured: true,
    viewCount: 12000000,
    source: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'xmneAJY0ZLQ',
    videoId: 'xmneAJY0ZLQ',
    title: 'Tùng Dương - TÁI SINH (Karaoke Tone Nam) | Tăng Duy Tân x Drum7',
    normalizedTitle: normalizeVietnamese(
      'Tùng Dương - TÁI SINH (Karaoke Tone Nam) | Tăng Duy Tân x Drum7',
    ),
    thumbnail: 'https://i.ytimg.com/vi/xmneAJY0ZLQ/hq720.jpg',
    channel: 'TUNG DUONG OFFICIAL',
    category: 'karaoke',
    isFeatured: true,
    viewCount: 8000000,
    source: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'LPrOVzOHgZQ',
    videoId: 'LPrOVzOHgZQ',
    title: 'Karaoke Sầu Tím Thiệp Hồng - Song Ca Quang Lê & Lệ Quyên',
    normalizedTitle: normalizeVietnamese(
      'Karaoke Sầu Tím Thiệp Hồng - Song Ca Quang Lê & Lệ Quyên',
    ),
    thumbnail: 'https://i.ytimg.com/vi/LPrOVzOHgZQ/hq720.jpg',
    channel: 'Quang Lê Official',
    category: 'karaoke',
    isFeatured: true,
    viewCount: 25000000,
    source: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'jl0t8fTfSm8',
    videoId: 'jl0t8fTfSm8',
    title: 'Karaoke Chân Ái - Phong Max Remix',
    normalizedTitle: normalizeVietnamese('Karaoke Chân Ái - Phong Max Remix'),
    thumbnail: 'https://i.ytimg.com/vi/jl0t8fTfSm8/hq720.jpg',
    channel: 'Đình Cường',
    category: 'remix',
    isFeatured: true,
    viewCount: 5000000,
    source: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
  {
    id: 'EaKQSA6hJzs',
    videoId: 'EaKQSA6hJzs',
    title: 'Karaoke Duyên Phận Vinahouse Remix | Quách Tuấn Du',
    normalizedTitle: normalizeVietnamese(
      'Karaoke Duyên Phận Vinahouse Remix | Quách Tuấn Du',
    ),
    thumbnail: 'https://i.ytimg.com/vi/EaKQSA6hJzs/hq720.jpg',
    channel: 'Karaoke KTV',
    category: 'vinahouse',
    isFeatured: true,
    viewCount: 3000000,
    source: 'seed',
    createdAt: '2026-01-01T00:00:00.000Z',
  },
];

function getOfflineFallback(
  category: Category,
  query: string,
  page: number,
  limit: number,
): SearchSongsResponse {
  const trimmed = query.trim();
  const filtered = OFFLINE_FALLBACK_SONGS.filter((song) => {
    const catOk = category === 'all' || song.category === category;
    const queryOk = !trimmed || matchesVietnameseQuery(song.title, trimmed);
    return catOk && queryOk;
  });

  const pool = filtered.length > 0 || trimmed ? filtered : OFFLINE_FALLBACK_SONGS;
  const total = pool.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  return {
    items: pool.slice(offset, offset + limit),
    total,
    totalPages,
    page,
    limit,
    category,
    query: trimmed,
    normalizedQuery: normalizeVietnamese(trimmed),
    canFetchMoreFromYoutube: false,
  };
}

export async function fetchRecommendedSongs(
  category: Category,
  page: number,
  limit: number = 6,
  signal?: AbortSignal,
): Promise<PaginatedSongsResponse> {
  const baseUrl = getServerBaseUrl();
  const url = `${baseUrl}/api/songs/recommended?category=${encodeURIComponent(
    category,
  )}&page=${page}&limit=${limit}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as PaginatedSongsResponse;
  } catch (err) {
    if (signal?.aborted) throw err;
    return getOfflineFallback(category, '', page, limit);
  }
}

export async function fetchSearchSongs(
  query: string,
  category: Category,
  page: number,
  limit: number = 6,
  signal?: AbortSignal,
): Promise<SearchSongsResponse> {
  const baseUrl = getServerBaseUrl();
  const url = `${baseUrl}/api/songs/search?q=${encodeURIComponent(
    query.trim(),
  )}&category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as SearchSongsResponse;
  } catch (err) {
    if (signal?.aborted) throw err;
    return getOfflineFallback(category, query, page, limit);
  }
}

export async function fetchSearchSuggestions(
  query: string,
  category: Category,
  signal?: AbortSignal,
): Promise<SearchSuggestionsResponse> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { query: '', category, suggestions: [] };
  }

  const baseUrl = getServerBaseUrl();
  const url = `${baseUrl}/api/songs/suggestions?q=${encodeURIComponent(
    trimmed,
  )}&category=${encodeURIComponent(category)}`;

  try {
    const res = await fetch(url, { signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as SearchSuggestionsResponse;
  } catch (err) {
    if (signal?.aborted) throw err;
    const fallbackMatches = OFFLINE_FALLBACK_SONGS.filter((song) =>
      matchesVietnameseQuery(song.title, trimmed),
    ).map((song) => ({ text: song.title, source: 'local' as const }));
    return { query: trimmed, category, suggestions: fallbackMatches };
  }
}

export async function fetchYoutubeMoreSongs(
  query: string,
  category: Category,
  page: number = 1,
  limit: number = 6,
  signal?: AbortSignal,
): Promise<YoutubeSearchResponse> {
  const baseUrl = getServerBaseUrl();
  const url = `${baseUrl}/api/songs/search-youtube?q=${encodeURIComponent(
    query.trim(),
  )}&category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`;

  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error(`Không thể tìm thêm trên YouTube (HTTP ${res.status}).`);
  }
  return (await res.json()) as YoutubeSearchResponse;
}
