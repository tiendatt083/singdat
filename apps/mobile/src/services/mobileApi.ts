import type {
  Category,
  PaginatedSongsResponse,
  SearchSongsResponse,
  YoutubeSearchResponse,
} from '@singdat/shared';

export function getServerBaseUrl(): string {
  // Dùng trực tiếp literal import.meta.env.VITE_SERVER_URL để Vite thay thế tĩnh khi build production
  let configured: string | undefined;
  try {
    configured = import.meta.env.VITE_SERVER_URL?.trim();
  } catch {
    configured = undefined;
  }

  if (configured) {
    return configured.replace(/\/+$/, '');
  }

  if (typeof window !== 'undefined' && window.location.hostname) {
    const protocol = window.location.protocol === 'https:' ? 'https:' : 'http:';
    return `${protocol}//${window.location.hostname}:3001`;
  }

  return 'http://localhost:3001';
}

export async function pingServerHealth(): Promise<void> {
  let controller: AbortController | null = null;
  let timerId: number | null = null;
  try {
    if (typeof AbortController !== 'undefined') {
      controller = new AbortController();
      timerId = window.setTimeout(() => controller?.abort(), 6000);
    }
    await fetch(`${getServerBaseUrl()}/api/health`, {
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch {
    // Không chặn luồng khi server đang khởi động
  } finally {
    if (timerId !== null) {
      window.clearTimeout(timerId);
    }
  }
}

export async function fetchRecommendedSongs(
  category: Category,
  page: number = 1,
  limit: number = 8,
  signal?: AbortSignal,
): Promise<PaginatedSongsResponse> {
  const url = `${getServerBaseUrl()}/api/songs/recommended?category=${encodeURIComponent(
    category,
  )}&page=${page}&limit=${limit}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Không thể tải danh sách bài hát đề xuất.');
  }
  return (await res.json()) as PaginatedSongsResponse;
}

export async function fetchSearchSongs(
  query: string,
  category: Category,
  page: number = 1,
  limit: number = 8,
  signal?: AbortSignal,
): Promise<SearchSongsResponse> {
  const url = `${getServerBaseUrl()}/api/songs/search?q=${encodeURIComponent(
    query.trim(),
  )}&category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Không thể tìm kiếm bài hát.');
  }
  return (await res.json()) as SearchSongsResponse;
}

export async function fetchYoutubeMoreSongs(
  query: string,
  category: Category,
  page: number = 1,
  limit: number = 8,
  signal?: AbortSignal,
): Promise<YoutubeSearchResponse> {
  const url = `${getServerBaseUrl()}/api/songs/search-youtube?q=${encodeURIComponent(
    query.trim(),
  )}&category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`;
  const res = await fetch(url, { signal });
  if (!res.ok) {
    throw new Error('Không thể tìm thêm trên YouTube lúc này.');
  }
  return (await res.json()) as YoutubeSearchResponse;
}
