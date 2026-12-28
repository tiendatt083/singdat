import { useKaraokeStore } from '../store/useKaraokeStore';

/**
 * Thanh điều khiển đáy màn hình TV phong cách macOS Dock nổi (ĐÚNG 7 NÚT):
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

  const dockBtnClass =
    'sd-focusable-row relative rounded-full h-[48px] xl:h-[52px] px-4 xl:px-5 flex items-center justify-center gap-2.5 text-[16px] xl:text-[18px] font-semibold text-white select-none bg-transparent hover:bg-white/20 focus-visible:bg-white/22 transition-colors';

  return (
    <nav
      data-tv-zone="bottombar"
      data-testid="bottom-control-bar"
      aria-label="Thanh điều khiển Karaoke"
      className="fixed bottom-4 inset-x-0 z-40 pointer-events-none flex items-center justify-center px-6"
    >
      {/* Thanh Dock nổi phong cách Apple Liquid Glass lơ lửng trên nền thẻ bài hát (khúc xạ màu ảnh cực đẹp như bản web) */}
      <div
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.08) 48%, rgba(61, 245, 223, 0.14) 100%)',
          backdropFilter: 'blur(18px) saturate(165%)',
          WebkitBackdropFilter: 'blur(18px) saturate(165%)',
          boxShadow:
            'inset 0 1.5px 1px rgba(255, 255, 255, 0.58), inset 0 -1.5px 2px rgba(61, 245, 223, 0.24), 0 18px 40px rgba(5, 20, 30, 0.45)',
        }}
        className="pointer-events-auto relative inline-flex items-center gap-1.5 xl:gap-2 p-1.5 rounded-full border border-white/35"
      >
        {/* Lớp ánh bóng thủy tinh lỏng phản chiếu nửa trên */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-1/2 rounded-full bg-gradient-to-b from-white/20 to-transparent"
        />

        {/* Nhóm 1: Âm lượng & Phát/Dừng */}
        {/* 1. Giảm */}
        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="ctrl-vol-down"
          data-testid="btn-vol-down"
          onClick={() => changeVolume(-10)}
          className={dockBtnClass}
        >
          <svg
            className="w-6 h-6 xl:w-7 xl:h-7 text-accent-primary shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">Giảm</span>
        </button>

        {/* 2. Dừng / Tiếp tục */}
        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="ctrl-toggle-play"
          data-testid="btn-toggle-play"
          onClick={() => togglePlay()}
          className={`${dockBtnClass} ${
            currentSong && !isPlaying
              ? 'bg-white/20 shadow-[inset_0_1px_1px_rgba(255,255,255,0.45)] text-accent-primary'
              : ''
          }`}
        >
          {showPauseAction ? (
            <svg
              className="w-6 h-6 xl:w-7 xl:h-7 text-accent-primary shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="4" width="4.5" height="16" rx="1.5" />
              <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg
              className="w-6 h-6 xl:w-7 xl:h-7 text-accent-live shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M6.5 4.8a1 1 0 0 1 1.52-.85l11.2 7.2a1 1 0 0 1 0 1.7l-11.2 7.2A1 1 0 0 1 6.5 19.2V4.8z" />
            </svg>
          )}
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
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
          className={dockBtnClass}
        >
          <svg
            className="w-6 h-6 xl:w-7 xl:h-7 text-accent-primary shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">Tăng</span>
        </button>

        {/* Vạch ngăn cách kính mờ kiểu macOS Dock */}
        <span aria-hidden="true" className="w-px h-7 bg-white/30 mx-1 shrink-0" />

        {/* Nhóm 2: Điều hướng bài hát */}
        {/* 4. Phát lại */}
        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="ctrl-replay"
          data-testid="btn-replay"
          onClick={() => replaySong()}
          className={dockBtnClass}
        >
          <svg
            className="w-6 h-6 xl:w-7 xl:h-7 text-accent-primary shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">Phát lại</span>
        </button>

        {/* 5. Qua bài */}
        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="ctrl-next"
          data-testid="btn-next"
          onClick={() => nextSong()}
          className={dockBtnClass}
        >
          <svg
            className="w-6 h-6 xl:w-7 xl:h-7 text-accent-primary shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4.5 5.6a1 1 0 0 1 1.54-.84l8.96 6.08a1 1 0 0 1 0 1.66l-8.96 6.08a1 1 0 0 1-1.54-.84V5.6z" />
            <rect x="17" y="5" width="2.8" height="14" rx="1.2" />
          </svg>
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">Qua bài</span>
        </button>

        {/* Vạch ngăn cách kính mờ kiểu macOS Dock */}
        <span aria-hidden="true" className="w-px h-7 bg-white/30 mx-1 shrink-0" />

        {/* Nhóm 3: Chế độ xem & Hàng chờ */}
        {/* 6. Thu phóng */}
        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="ctrl-fullscreen"
          data-testid="btn-fullscreen"
          onClick={() => toggleFullscreen()}
          className={`${dockBtnClass} ${
            isFullscreen
              ? 'bg-white/22 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)] text-accent-primary'
              : ''
          }`}
        >
          <svg
            className="w-6 h-6 xl:w-7 xl:h-7 text-accent-primary shrink-0 drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">Thu phóng</span>
          {isFullscreen && (
            <span
              aria-hidden="true"
              className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-accent-primary"
            />
          )}
        </button>

        {/* 7. Đã chọn (thủy tinh lỏng đồng màu + chấm sáng macOS Dock bên dưới khi đang mở Hàng chờ) */}
        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="ctrl-queue"
          data-testid="btn-queue"
          onClick={() => toggleQueuePanel()}
          className={`${dockBtnClass} ${
            isQueueOpen
              ? 'bg-white/22 shadow-[inset_0_1px_1px_rgba(255,255,255,0.5)]'
              : ''
          }`}
        >
          <svg
            className="w-6 h-6 xl:w-7 xl:h-7 shrink-0 text-accent-primary drop-shadow-[0_1px_3px_rgba(0,0,0,0.4)]"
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
          <span className="whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">Đã chọn</span>
          <span
            data-testid="queue-badge-count"
            className="min-w-[26px] h-6 px-2 rounded-full bg-accent-secondary text-white text-[14px] font-bold flex items-center justify-center tabular-nums shadow-sm"
          >
            {queueLength}
          </span>
          {isQueueOpen && (
            <span
              aria-hidden="true"
              className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-accent-primary"
            />
          )}
        </button>
      </div>
    </nav>
  );
}
