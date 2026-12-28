import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
const YOUTUBE_ENRICH_DEBOUNCE_MS = 850;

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
  mobileNowPlaying?: ReactNode;
  onSelectSong: (song: Song) => void;
  onPrioritizeSong: (song: Song) => void;
  onNotify: (message: string, tone?: 'info' | 'success' | 'priority' | 'warning') => void;
}

/**
 * Tìm kiếm tức thì & 5 tab thể loại trên Mobile/Desktop (cuộn trượt mượt như bản TV, không chia trang).
 */
export function MobileSongBrowser({
  mobileNowPlaying,
  onSelectSong,
  onPrioritizeSong,
  onNotify,
}: MobileSongBrowserProps) {
  const [activeCategory, setActiveCategory] = useState<Category>('karaoke');
  const [searchQuery, setSearchQuery] = useState('');
  const [songs, setSongs] = useState<Song[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [canFetchMore, setCanFetchMore] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [isFetchingYoutube, setIsFetchingYoutube] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);
  const [submitNonce, setSubmitNonce] = useState(0);

  const feedbackTimerRef = useRef<number | null>(null);
  const loadMoreSentinelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const useYoutubePagingRef = useRef(false);

  const dismissKeyboard = (triggerImmediateYoutube: boolean = false) => {
    searchInputRef.current?.blur();
    if (triggerImmediateYoutube && searchQuery.trim().length >= 2) {
      setSubmitNonce((n) => n + 1);
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Tự cuộn về đầu danh sách mỗi khi đổi tab hoặc gõ từ khóa tìm kiếm mới
  useEffect(() => {
    if (typeof window !== 'undefined' && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
  }, [activeCategory, searchQuery]);

  // Nạp batch đầu tiên (DB nội bộ tức thì 220ms - 0 quota; tự tìm thêm YouTube sau 850ms ngừng gõ hoặc ngay khi nhấn Enter)
  useEffect(() => {
    const controller = new AbortController();
    const trimmed = searchQuery.trim();
    const delay = trimmed.length > 0 ? SEARCH_DEBOUNCE_MS : 0;
    let ytTimer: number | null = null;

    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setIsFetchingYoutube(false);
      setErrorMsg(null);
      setPage(1);
      useYoutubePagingRef.current = false;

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
          setIsLoading(false);

          // Nếu kho nội bộ ít hơn 12 bài -> đợi người dùng ngừng gõ đủ 850ms (hoặc bấm Enter) mới gọi YouTube để tiết kiệm quota
          if (data.total < 12 && trimmed.length >= 2) {
            const ytDelay = submitNonce > 0 ? 0 : YOUTUBE_ENRICH_DEBOUNCE_MS - SEARCH_DEBOUNCE_MS;
            ytTimer = window.setTimeout(async () => {
              if (controller.signal.aborted) return;
              setIsFetchingYoutube(true);
              try {
                const ytData = await fetchYoutubeMoreSongs(
                  trimmed,
                  activeCategory,
                  1,
                  BATCH_LIMIT,
                  controller.signal,
                );
                const merged = (ytData.items.length > 0 ? ytData.items : initial).slice(
                  0,
                  MAX_DISPLAY_SONGS,
                );
                useYoutubePagingRef.current = ytData.items.length > 0;
                setSongs(merged);
                setHasMore(1 < ytData.totalPages && merged.length < MAX_DISPLAY_SONGS);
                setCanFetchMore(false);
              } catch {
                if (!controller.signal.aborted) {
                  setCanFetchMore(true);
                }
              } finally {
                if (!controller.signal.aborted) {
                  setIsFetchingYoutube(false);
                }
              }
            }, Math.max(0, ytDelay));
          } else {
            setCanFetchMore(false);
          }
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
      if (ytTimer !== null) window.clearTimeout(ytTimer);
      controller.abort();
    };
  }, [activeCategory, searchQuery, submitNonce]);

  // Tự nạp thêm bài khi người dùng cuộn xuống gần cuối (tối đa 150 bài)
  const loadNextBatch = useCallback(async () => {
    if (!hasMore || isLoading || isLoadingMore || isFetchingYoutube) return;

    const nextPage = page + 1;
    const trimmed = searchQuery.trim();
    setIsLoadingMore(true);

    try {
      const data = trimmed
        ? useYoutubePagingRef.current
          ? await fetchYoutubeMoreSongs(trimmed, activeCategory, nextPage, BATCH_LIMIT)
          : await fetchSearchSongs(trimmed, activeCategory, nextPage, BATCH_LIMIT)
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
      {/* Khối đứng im (Sticky) khi cuộn danh sách bài hát: Đang phát (Mobile/iPad) + Ô tìm kiếm + 5 Tab thể loại */}
      <div
        style={{
          backdropFilter: 'blur(14px)',
          WebkitBackdropFilter: 'blur(14px)',
        }}
        className="sticky top-[57px] z-10 -mx-3.5 md:-mx-6 px-3.5 md:px-6 pt-2 pb-1.5 bg-[#1B4E6B]/95 border-b border-white/10 flex flex-col gap-2"
      >
        {mobileNowPlaying && <div className="lg:hidden">{mobileNowPlaying}</div>}

        {/* Ô nhập tìm kiếm dùng bàn phím gốc điện thoại — nhấn nút Tìm/Enter màu xanh sẽ tự ẩn bàn phím */}
        <form
          action=""
          onSubmit={(e) => {
            e.preventDefault();
            dismissKeyboard(true);
          }}
          className="relative flex items-center"
        >
          <svg
            className="w-4 h-4 md:w-5 md:h-5 text-accent-primary absolute left-3.5 pointer-events-none"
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
            ref={searchInputRef}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            data-testid="mobile-search-input"
            value={searchQuery}
            onChange={(e) => {
              setSubmitNonce(0);
              setSearchQuery(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                dismissKeyboard(true);
              }
            }}
            placeholder="Tìm tên bài hát, ca sĩ..."
            aria-label="Tìm tên bài hát"
            className="w-full h-10 md:h-11 rounded-xl md:rounded-2xl bg-surface border border-surface pl-10 md:pl-11 pr-4 text-[16px] md:text-mobile-title text-ink-primary placeholder:text-ink-secondary/70 outline-none focus:border-accent-primary"
          />
        </form>

        {/* 5 tab thể loại cuộn ngang đúng thứ tự — chừa khoảng đệm py-1.5 để viền sáng không bị cắt trên/dưới */}
        <div
          data-testid="mobile-category-tabs"
          role="tablist"
          aria-label="Thể loại nhạc"
          className="flex items-center gap-2 overflow-x-auto no-scrollbar py-1.5 -my-1 px-1 -mx-1"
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
                className={`sd-focusable-row sd-surface rounded-xl px-4 md:px-5 h-9 md:h-10 shrink-0 text-mobile-body font-bold whitespace-nowrap ${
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
      </div>

      {/* Tiêu đề phụ (đã bỏ số lượng bài bên phải cho gọn) */}
      <div className="flex items-center px-0.5">
        <span className="text-mobile-caption font-semibold text-ink-secondary uppercase tracking-wider truncate">
          {trimmedQuery ? `Kết quả cho "${trimmedQuery}"` : 'Bài hát đề xuất'}
        </span>
      </div>

      {/* Danh sách bài hát: chạm cuộn sẽ tự ẩn bàn phím để khối sticky trên iOS luôn đứng im chuẩn */}
      <div
        className="flex flex-col gap-3"
        onTouchStart={() => {
          if (document.activeElement === searchInputRef.current) {
            dismissKeyboard();
          }
        }}
      >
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
              {trimmedQuery
                ? `Không tìm thấy bài hát cho "${trimmedQuery}"`
                : 'Chưa có bài hát trong mục này'}
            </p>
            <p className="text-mobile-body text-ink-secondary">
              {canFetchMore
                ? 'Bấm nút "Tìm thêm trên YouTube" bên dưới để thử tìm lại.'
                : 'Hãy thử từ khóa ngắn gọn hơn hoặc chuyển sang tab All.'}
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
                  className="sd-surface rounded-2xl p-2.5 md:p-3 flex flex-col justify-between gap-2 md:gap-2.5"
                >
                  <div className="flex items-center gap-2.5 md:flex-col md:items-stretch md:gap-2">
                    <img
                      src={song.thumbnail}
                      alt={song.title}
                      loading="lazy"
                      className="w-32 md:w-full aspect-video rounded-xl object-cover bg-[#122B38] shrink-0"
                    />
                    <div className="min-w-0 flex-1 w-full">
                      <h3 className="text-[13.5px] leading-[1.35] md:text-[15px] font-semibold text-ink-primary line-clamp-3 md:line-clamp-2 md:min-h-[2.7em]">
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
                      className={`sd-focusable h-9 md:h-10 rounded-xl border text-mobile-body font-bold flex items-center justify-center gap-1.5 ${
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
                      className={`sd-focusable h-9 md:h-10 rounded-xl border text-mobile-body font-bold flex items-center justify-center gap-1.5 ${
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
