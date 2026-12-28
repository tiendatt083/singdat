import { useCallback, useEffect, useRef, useState } from 'react';
import type { Category, Song } from '@singdat/shared';
import {
  fetchRecommendedSongs,
  fetchSearchSongs,
  fetchYoutubeMoreSongs,
} from '../services/mobileApi';

const MOBILE_CATEGORY_TABS: readonly { id: Category; label: string }[] = [
  { id: 'karaoke', label: 'Karaoke' },
  { id: 'all', label: 'All' },
  { id: 'remix', label: 'REMIX' },
  { id: 'vinahouse', label: 'Vinahouse' },
  { id: 'dj', label: 'DJ' },
] as const;

const BATCH_LIMIT = 24;
const MAX_DISPLAY_SONGS = 150;
const SEARCH_DEBOUNCE_MS = 220;

function mergeUniqueSongs(prev: Song[], next: Song[]): Song[] {
  const seen = new Set(prev.map((s) => s.videoId));
  const merged = [...prev];
  for (const song of next) {
    if (merged.length >= MAX_DISPLAY_SONGS) break;
    if (!seen.has(song.videoId)) {
      seen.add(song.videoId);
      merged.push(song);
    }
  }
  return merged;
}

interface MobileSongBrowserProps {
  onSelectSong: (song: Song) => void;
  onPrioritizeSong: (song: Song) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'priority' | 'warning') => void;
}

/**
 * Tìm kiếm tức thì & 5 tab thể loại trên Mobile/Desktop (cuộn trượt mượt như bản TV, không chia trang).
 */
export function MobileSongBrowser({
  onSelectSong,
  onPrioritizeSong,
  onNotify,
}: MobileSongBrowserProps) {
  const [activeCategory, setActiveCategory] = useState<Category>('karaoke');
  const [searchQuery, setSearchQuery] = useState('');
  const [songs, setSongs] = useState<Song[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [totalSongs, setTotalSongs] = useState(0);
  const [canFetchMore, setCanFetchMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isFetchingYoutube, setIsFetchingYoutube] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);

  const feedbackTimerRef = useRef<number | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);

  // Nạp batch đầu tiên khi đổi tab hoặc từ khóa
  useEffect(() => {
    const controller = new AbortController();
    const trimmed = searchQuery.trim();
    const delay = trimmed.length > 0 ? SEARCH_DEBOUNCE_MS : 0;

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setErrorMsg(null);
      setPage(1);
      try {
        if (!trimmed) {
          const data = await fetchRecommendedSongs(
            activeCategory,
            1,
            BATCH_LIMIT,
            controller.signal,
          );
          const initial = data.items.slice(0, MAX_DISPLAY_SONGS);
          setSongs(initial);
          setHasMore(1 < data.totalPages && initial.length < MAX_DISPLAY_SONGS);
          setTotalSongs(data.total);
          setCanFetchMore(false);
        } else {
          const data = await fetchSearchSongs(
            trimmed,
            activeCategory,
            1,
            BATCH_LIMIT,
            controller.signal,
          );
          const initial = data.items.slice(0, MAX_DISPLAY_SONGS);
          setSongs(initial);
          setHasMore(1 < data.totalPages && initial.length < MAX_DISPLAY_SONGS);
          setTotalSongs(data.total);
          setCanFetchMore(
            data.canFetchMoreFromYoutube || (data.total < 6 && trimmed.length >= 3),
          );
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setErrorMsg('Không thể tải danh sách bài hát. Vui lòng thử lại.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      }
    }, delay);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [activeCategory, searchQuery]);

  // Tự nạp thêm bài khi người dùng cuộn xuống gần cuối (tối đa 150 bài)
  const loadNextBatch = useCallback(async () => {
    if (!hasMore || isLoading || isLoadingMore || isFetchingYoutube) return;

    const nextPage = page + 1;
    const trimmed = searchQuery.trim();
    setIsLoadingMore(true);

    try {
      const data = trimmed
        ? await fetchSearchSongs(trimmed, activeCategory, nextPage, BATCH_LIMIT)
        : await fetchRecommendedSongs(activeCategory, nextPage, BATCH_LIMIT);

      let nextCount = 0;
      setSongs((prev) => {
        const merged = mergeUniqueSongs(prev, data.items);
        nextCount = merged.length;
        return merged;
      });
      setPage(nextPage);
      setHasMore(nextPage < data.totalPages && nextCount < MAX_DISPLAY_SONGS);
    } catch {
      // Giữ nguyên danh sách hiện tại
    } finally {
      setIsLoadingMore(false);
    }
  }, [activeCategory, hasMore, isFetchingYoutube, isLoading, isLoadingMore, page, searchQuery]);

  useEffect(() => {
    const sentinel = loadMoreSentinelRef.current;
    if (!sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadNextBatch();
        }
      },
      { rootMargin: '280px' },
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loadNextBatch]);

  useEffect(() => {
    return () => {
      if (feedbackTimerRef.current !== null) {
        window.clearTimeout(feedbackTimerRef.current);
      }
    };
  }, []);

  const flashButton = (key: string) => {
    setJustAddedKey(key);
    if (feedbackTimerRef.current !== null) {
      window.clearTimeout(feedbackTimerRef.current);
    }
    feedbackTimerRef.current = window.setTimeout(() => {
      setJustAddedKey(null);
      feedbackTimerRef.current = null;
    }, 600);
  };

  const handleFetchMoreYoutube = async () => {
    const trimmed = searchQuery.trim();
    if (!trimmed || isFetchingYoutube) return;

    setIsFetchingYoutube(true);
    try {
      const data = await fetchYoutubeMoreSongs(trimmed, activeCategory, 1, BATCH_LIMIT);
      const initial = data.items.slice(0, MAX_DISPLAY_SONGS);
      setPage(1);
      setSongs(initial);
      setHasMore(1 < data.totalPages && initial.length < MAX_DISPLAY_SONGS);
      setTotalSongs(data.total);
      setCanFetchMore(false);
      onNotify(
        data.items.length > 0
          ? `Đã tìm thêm ${data.total} bài trên YouTube`
          : `Không có thêm kết quả YouTube cho "${trimmed}"`,
        data.items.length > 0 ? 'success' : 'info',
      );
    } catch {
      onNotify('Không thể tìm thêm trên YouTube lúc này.', 'warning');
    } finally {
      setIsFetchingYoutube(false);
    }
  };

  const trimmedQuery = searchQuery.trim();
  const showSkeleton = (isLoading || isFetchingYoutube) && songs.length === 0;

  return (
    <section className="flex flex-col gap-3">
      {/* Ô nhập tìm kiếm dùng bàn phím gốc điện thoại */}
      <div className="relative flex items-center">
        <svg
          className="w-5 h-5 text-accent-primary absolute left-3.5 pointer-events-none"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>

        <input
          type="search"
          data-testid="mobile-search-input"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Tìm tên bài hát, ca sĩ..."
          aria-label="Tìm tên bài hát"
          className="w-full h-12 rounded-2xl bg-surface border border-surface pl-11 pr-16 text-mobile-title text-ink-primary placeholder:text-ink-secondary/70 outline-none focus:border-accent-primary"
        />

        {searchQuery.length > 0 && (
          <button
            type="button"
            data-testid="btn-clear-search"
            onClick={() => setSearchQuery('')}
            className="absolute right-2.5 px-2.5 py-1 rounded-lg bg-surface-hover text-mobile-caption font-semibold text-accent-secondary"
          >
            Xóa
          </button>
        )}
      </div>

      {/* 5 tab thể loại cuộn ngang đúng thứ tự (KHÔNG có Thêm) */}
      <div
        data-testid="mobile-category-tabs"
        role="tablist"
        aria-label="Thể loại nhạc"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
      >
        {MOBILE_CATEGORY_TABS.map((tab) => {
          const isActive = tab.id === activeCategory;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              data-testid={`mobile-tab-${tab.id}`}
              onClick={() => setActiveCategory(tab.id)}
              className={`sd-focusable sd-surface rounded-xl px-5 h-10 shrink-0 text-mobile-body font-bold whitespace-nowrap ${
                isActive
                  ? 'text-accent-primary bg-accent-primary/15 border-accent-primary/60'
                  : 'text-ink-secondary'
              }`}
            >
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tiêu đề phụ */}
      <div className="flex items-center justify-between px-0.5">
        <span className="text-mobile-caption font-semibold text-ink-secondary uppercase tracking-wider">
          {trimmedQuery ? `Kết quả cho "${trimmedQuery}"` : 'Bài hát đề xuất'}
        </span>
        <span className="text-mobile-caption text-ink-secondary tabular-nums">
          {totalSongs} bài
        </span>
      </div>

      {/* Danh sách bài hát: 1 cột trên Mobile, 2 cột trên Tablet/iPad, 3 cột trên Laptop/Desktop */}
      <div className="flex flex-col gap-3">
        {errorMsg ? (
          <div className="sd-surface rounded-2xl p-5 text-center text-mobile-body text-accent-secondary">
            {errorMsg}
          </div>
        ) : showSkeleton ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={`mob-skel-${idx}`}
                className="sd-surface rounded-2xl p-3 flex flex-col gap-2.5 animate-pulse"
              >
                <div className="flex items-start gap-3">
                  <div className="w-28 aspect-video rounded-xl bg-white/10 shrink-0" />
                  <div className="flex-1 flex flex-col gap-2">
                    <div className="h-4 w-5/6 rounded bg-white/10" />
                    <div className="h-3 w-1/2 rounded bg-white/10" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="h-10 rounded-xl bg-white/10" />
                  <div className="h-10 rounded-xl bg-white/10" />
                </div>
              </div>
            ))}
          </div>
        ) : songs.length === 0 ? (
          <div className="sd-surface rounded-2xl p-6 text-center flex flex-col gap-2">
            <p className="text-mobile-title text-ink-primary font-semibold">
              Chưa tìm thấy &ldquo;{trimmedQuery}&rdquo; trong kho nội bộ
            </p>
            <p className="text-mobile-body text-ink-secondary">
              Bấm nút &ldquo;Tìm thêm trên YouTube&rdquo; bên dưới để tìm bài hát ngay.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-3">
            {songs.map((song, idx) => {
              const addedNormal = justAddedKey === `add:${song.videoId}`;
              const addedPrio = justAddedKey === `prio:${song.videoId}`;
              return (
                <article
                  key={song.videoId}
                  data-testid={`mobile-song-${idx}`}
                  className="sd-surface rounded-2xl p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start gap-3 md:flex-col md:gap-2">
                    <img
                      src={song.thumbnail}
                      alt={song.title}
                      loading="lazy"
                      className="w-28 md:w-full aspect-video rounded-xl object-cover bg-[#122B38] shrink-0"
                    />
                    <div className="min-w-0 flex-1 w-full">
                      <h3 className="text-mobile-title font-semibold text-ink-primary line-clamp-2 md:min-h-[2.8em]">
                        {song.title}
                      </h3>
                    </div>
                  </div>

                  {/* 2 nút thao tác hài hòa đồng bộ TV: Chọn bài (Ngọc sáng) & Ưu tiên (Kính trắng) */}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      data-testid={`btn-add-song-${idx}`}
                      onClick={() => {
                        flashButton(`add:${song.videoId}`);
                        onSelectSong(song);
                      }}
                      className={`sd-focusable h-10 rounded-xl border text-mobile-body font-bold flex items-center justify-center gap-1.5 ${
                        addedNormal
                          ? 'bg-accent-live/25 border-accent-live text-accent-live'
                          : 'bg-accent-primary/15 border-accent-primary/55 text-accent-primary'
                      }`}
                    >
                      <span>{addedNormal ? '✓ Đã chọn' : '+ Chọn bài'}</span>
                    </button>

                    <button
                      type="button"
                      data-testid={`btn-prio-song-${idx}`}
                      onClick={() => {
                        flashButton(`prio:${song.videoId}`);
                        onPrioritizeSong(song);
                      }}
                      className={`sd-focusable h-10 rounded-xl border text-mobile-body font-bold flex items-center justify-center gap-1.5 ${
                        addedPrio
                          ? 'bg-accent-primary text-[#0D2534] border-accent-primary'
                          : 'bg-white/12 border-white/25 text-white hover:bg-white/20'
                      }`}
                    >
                      <span>{addedPrio ? '✓ Đã ưu tiên' : '★ Ưu tiên'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {/* Nút Tìm thêm trên YouTube khi < 6 kết quả và q.length >= 3 */}
        {canFetchMore && trimmedQuery.length >= 3 && !isLoading && (
          <button
            type="button"
            data-testid="mobile-btn-search-youtube"
            disabled={isFetchingYoutube}
            onClick={() => void handleFetchMoreYoutube()}
            className="sd-focusable h-12 rounded-2xl bg-accent-primary/15 border border-accent-primary text-accent-primary text-mobile-body font-bold flex items-center justify-center gap-2"
          >
            <svg
              className="w-5 h-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
            <span className="truncate px-2">
              {isFetchingYoutube
                ? 'Đang tìm trên YouTube...'
                : `Tìm thêm trên YouTube cho "${trimmedQuery}"`}
            </span>
          </button>
        )}

        {/* Điểm kích hoạt tự nạp thêm bài khi cuộn xuống gần cuối (không chia trang) */}
        {hasMore && !showSkeleton && (
          <div
            ref={loadMoreSentinelRef}
            className="py-4 text-center text-mobile-caption text-ink-secondary"
          >
            {isLoadingMore ? 'Đang tải thêm bài hát...' : ''}
          </div>
        )}
      </div>
    </section>
  );
}
