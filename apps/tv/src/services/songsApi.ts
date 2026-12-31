import {
  matchesVietnameseQuery,
  normalizeVietnamese,
  type Category,
  type PaginatedSongsResponse,
  type SearchSongsResponse,
  type SearchSuggestionItem,
  type SearchSuggestionsResponse,
  type Song,
  type YoutubeSearchResponse,
} from '@singdat/shared';
import { getServerBaseUrl } from './tvSocketBridge';

let jsonpSeq = 0;

/**
 * Gọi trực tiếp YouTube Autocomplete (JSONP) từ chính mạng Internet Việt Nam của Tivi:
 * - 0 quota, không dính CORS kể cả khi chạy từ file:// trên Tizen TV.
 * - Dùng làm nguồn dự phòng tức thì khi server Render bị Google hạn chế IP datacenter.
 */
function fetchDirectYoutubeJsonp(
  query: string,
  signal?: AbortSignal,
): Promise<string[]> {
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    return Promise.resolve([]);
  }
  if (signal?.aborted) return Promise.resolve([]);

  return new Promise<string[]>((resolve) => {
    jsonpSeq += 1;
    const cbName = `__sdYtSuggest_${Date.now()}_${jsonpSeq}`;
    const script = document.createElement('script');
    let settled = false;

    const cleanup = () => {
      if (timerId !== null) {
        window.clearTimeout(timerId);
        timerId = null;
      }
      if (signal) {
        signal.removeEventListener('abort', onAbort);
      }
      try {
        delete (window as unknown as Record<string, unknown>)[cbName];
      } catch {
        (window as unknown as Record<string, unknown>)[cbName] = undefined;
      }
      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    };

    const finish = (items: string[]) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(items);
    };

    const onAbort = () => finish([]);
    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    let timerId: number | null = window.setTimeout(() => finish([]), 2500);

    (window as unknown as Record<string, unknown>)[cbName] = (payload: unknown) => {
      if (!Array.isArray(payload) || !Array.isArray(payload[1])) {
        finish([]);
        return;
      }
      const list = (payload[1] as unknown[])
        .map((entry) =>
          Array.isArray(entry) && typeof entry[0] === 'string'
            ? entry[0].trim()
            : typeof entry === 'string'
              ? entry.trim()
              : '',
        )
        .filter(Boolean);
      finish(list);
    };

    script.async = true;
    script.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=vi&gl=vn&q=${encodeURIComponent(
      query,
    )}&callback=${cbName}`;
    script.onerror = () => finish([]);
    document.head.appendChild(script);
  });
}

function isCleanClientSuggestion(text: string, category: Category): boolean {
  if (category === 'all') return true;
  const padded = ` ${normalizeVietnamese(text)} `;
  const blocked = ['lyrics', 'lyric', 'loi bai hat', 'fancam', 'reaction', 'vlog', 'tiktok', 'shorts', 'vietsub'];
  return !blocked.some((word) => padded.includes(` ${word} `));
}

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

  const lower = trimmed.toLowerCase();
  const baseUrl = getServerBaseUrl();
  const url = `${baseUrl}/api/songs/suggestions?q=${encodeURIComponent(
    lower,
  )}&category=${encodeURIComponent(category)}`;

  let serverItems: SearchSuggestionItem[] = [];
  try {
    const res = await fetch(url, { signal });
    if (res.ok) {
      const data = (await res.json()) as SearchSuggestionsResponse;
      serverItems = Array.isArray(data.suggestions) ? data.suggestions : [];
    }
  } catch (err) {
    if (signal?.aborted) throw err;
  }

  const serverYtItems = serverItems.filter((item) => item.source === 'youtube');
  const serverLocalItems = serverItems.filter((item) => item.source === 'local');

  // Nếu server trả ít hơn 4 gợi ý YouTube -> TV tự hỏi thẳng YouTube Autocomplete (JSONP từ IP Việt Nam, 0 quota)
  let directYtTexts: string[] = [];
  if (serverYtItems.length < 4 && !signal?.aborted) {
    const prefixQuery =
      category === 'all'
        ? lower
        : category === 'karaoke'
          ? lower.includes('karaoke')
            ? lower
            : `karaoke ${lower}`
          : `${lower} karaoke ${category}`;

    const [prefixList, plainList] = await Promise.all([
      fetchDirectYoutubeJsonp(prefixQuery, signal),
      prefixQuery !== lower
        ? fetchDirectYoutubeJsonp(lower, signal)
        : Promise.resolve<string[]>([]),
    ]);
    directYtTexts = [...prefixList, ...plainList];
  }

  const seen = new Set<string>();
  const merged: SearchSuggestionItem[] = [];
  const pushUnique = (text: string, source: 'youtube' | 'local') => {
    const cleaned = text.trim();
    const norm = normalizeVietnamese(cleaned);
    if (!cleaned || !norm || seen.has(norm)) return;
    seen.add(norm);
    merged.push({ text: cleaned, source });
  };

  // Luôn ưu tiên tối đa 8 dòng gợi ý YouTube lên hàng đầu
  for (const item of serverYtItems) {
    pushUnique(item.text, 'youtube');
    if (merged.length >= 8) break;
  }
  for (const text of directYtTexts) {
    if (merged.length >= 8) break;
    if (!isCleanClientSuggestion(text, category)) continue;
    pushUnique(text, 'youtube');
  }

  // Bổ sung tối đa 2 dòng bài có sẵn ở phía dưới
  let localCount = 0;
  for (const item of serverLocalItems) {
    const before = merged.length;
    pushUnique(item.text, 'local');
    if (merged.length > before) localCount += 1;
    if (localCount >= 2 || merged.length >= 10) break;
  }

  if (merged.length === 0) {
    const fallbackMatches = OFFLINE_FALLBACK_SONGS.filter((song) =>
      matchesVietnameseQuery(song.title, trimmed),
    ).map((song) => ({ text: song.title, source: 'local' as const }));
    return { query: trimmed, category, suggestions: fallbackMatches };
  }

  return { query: trimmed, category, suggestions: merged };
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
