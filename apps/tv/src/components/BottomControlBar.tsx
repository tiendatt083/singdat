import { useKaraokeStore } from '../store/useKaraokeStore';

/**
 * Thanh điều khiển đáy màn hình TV — ĐÚNG 7 NÚT gọn gàng cân đối:
 * 1. Giảm | 2. Dừng / Tiếp tục | 3. Tăng | 4. Phát lại | 5. Qua bài | 6. Thu phóng | 7. Đã chọn
 */
export function BottomControlBar() {
  const isPlaying = useKaraokeStore((s) => s.isPlaying);
  const currentSong = useKaraokeStore((s) => s.currentSong);
  const isFullscreen = useKaraokeStore((s) => s.isFullscreen);
  const rightPanelMode = useKaraokeStore((s) => s.rightPanelMode);
  const queueLength = useKaraokeStore((s) => s.queue.length);

  const changeVolume = useKaraokeStore((s) => s.changeVolume);
  const togglePlay = useKaraokeStore((s) => s.togglePlay);
  const replaySong = useKaraokeStore((s) => s.replaySong);
  const nextSong = useKaraokeStore((s) => s.nextSong);
  const toggleFullscreen = useKaraokeStore((s) => s.toggleFullscreen);
  const toggleQueuePanel = useKaraokeStore((s) => s.toggleQueuePanel);

  const isQueueOpen = rightPanelMode === 'queue';
  const showPauseAction = Boolean(currentSong && isPlaying);

  const baseBtnClass =
    'sd-focusable sd-surface rounded-2xl h-14 xl:h-[62px] min-w-[132px] xl:min-w-[154px] px-4 xl:px-5 flex items-center justify-center gap-2.5 text-tv-body font-semibold text-ink-primary select-none';

  return (
    <nav
      data-tv-zone="bottombar"
      data-testid="bottom-control-bar"
      aria-label="Thanh điều khiển Karaoke"
      className="shrink-0 flex items-center justify-center gap-3 xl:gap-4 pt-1"
    >
      {/* 1. Giảm */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-vol-down"
        data-testid="btn-vol-down"
        onClick={() => changeVolume(-10)}
        className={baseBtnClass}
      >
        <svg
          className="w-7 h-7 xl:w-8 xl:h-8 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <line x1="16" y1="12" x2="22" y2="12" />
        </svg>
        <span className="whitespace-nowrap">Giảm</span>
      </button>

      {/* 2. Dừng / Tiếp tục */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-toggle-play"
        data-testid="btn-toggle-play"
        onClick={() => togglePlay()}
        className={`${baseBtnClass} ${
          currentSong && !isPlaying
            ? 'border-accent-primary/70 text-accent-primary'
            : ''
        }`}
      >
        {showPauseAction ? (
          <svg
            className="w-7 h-7 xl:w-8 xl:h-8 text-accent-primary shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <rect x="6" y="4" width="4.5" height="16" rx="1.5" />
            <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" />
          </svg>
        ) : (
          <svg
            className="w-7 h-7 xl:w-8 xl:h-8 text-accent-live shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M6.5 4.8a1 1 0 0 1 1.52-.85l11.2 7.2a1 1 0 0 1 0 1.7l-11.2 7.2A1 1 0 0 1 6.5 19.2V4.8z" />
          </svg>
        )}
        <span className="whitespace-nowrap">
          {showPauseAction ? 'Dừng' : 'Tiếp tục'}
        </span>
      </button>

      {/* 3. Tăng */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-vol-up"
        data-testid="btn-vol-up"
        onClick={() => changeVolume(10)}
        className={baseBtnClass}
      >
        <svg
          className="w-7 h-7 xl:w-8 xl:h-8 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
          <line x1="19" y1="9" x2="19" y2="15" />
          <line x1="16" y1="12" x2="22" y2="12" />
        </svg>
        <span className="whitespace-nowrap">Tăng</span>
      </button>

      {/* 4. Phát lại */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-replay"
        data-testid="btn-replay"
        onClick={() => replaySong()}
        className={baseBtnClass}
      >
        <svg
          className="w-7 h-7 xl:w-8 xl:h-8 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
          <path d="M3 3v5h5" />
        </svg>
        <span className="whitespace-nowrap">Phát lại</span>
      </button>

      {/* 5. Qua bài */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-next"
        data-testid="btn-next"
        onClick={() => nextSong()}
        className={baseBtnClass}
      >
        <svg
          className="w-7 h-7 xl:w-8 xl:h-8 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M4.5 5.6a1 1 0 0 1 1.54-.84l8.96 6.08a1 1 0 0 1 0 1.66l-8.96 6.08a1 1 0 0 1-1.54-.84V5.6z" />
          <rect x="17" y="5" width="2.8" height="14" rx="1.2" />
        </svg>
        <span className="whitespace-nowrap">Qua bài</span>
      </button>

      {/* 6. Thu phóng */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-fullscreen"
        data-testid="btn-fullscreen"
        onClick={() => toggleFullscreen()}
        className={`${baseBtnClass} ${
          isFullscreen
            ? 'bg-accent-primary/20 border-accent-primary text-accent-primary'
            : ''
        }`}
      >
        <svg
          className="w-7 h-7 xl:w-8 xl:h-8 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <polyline points="15 3 21 3 21 9" />
          <polyline points="9 21 3 21 3 15" />
          <line x1="21" y1="3" x2="14" y2="10" />
          <line x1="3" y1="21" x2="10" y2="14" />
        </svg>
        <span className="whitespace-nowrap">Thu phóng</span>
      </button>

      {/* 7. Đã chọn (đồng màu với 6 nút còn lại, sáng viền Ngọc khi đang mở) */}
      <button
        type="button"
        data-tv-focusable="true"
        data-tv-id="ctrl-queue"
        data-testid="btn-queue"
        onClick={() => toggleQueuePanel()}
        className={`${baseBtnClass} ${
          isQueueOpen
            ? 'border-accent-primary shadow-focus-cyan text-ink-primary'
            : ''
        }`}
      >
        <svg
          className="w-7 h-7 xl:w-8 xl:h-8 shrink-0 text-accent-primary"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <line x1="8" y1="6" x2="21" y2="6" />
          <line x1="8" y1="12" x2="21" y2="12" />
          <line x1="8" y1="18" x2="21" y2="18" />
          <circle cx="4" cy="6" r="1.2" fill="currentColor" />
          <circle cx="4" cy="12" r="1.2" fill="currentColor" />
          <circle cx="4" cy="18" r="1.2" fill="currentColor" />
        </svg>
        <span className="whitespace-nowrap">Đã chọn</span>
        <span
          data-testid="queue-badge-count"
          className="min-w-[28px] h-7 px-2 rounded-full bg-accent-secondary text-ink-primary text-tv-caption font-bold flex items-center justify-center tabular-nums"
        >
          {queueLength}
        </span>
      </button>
    </nav>
  );
}
