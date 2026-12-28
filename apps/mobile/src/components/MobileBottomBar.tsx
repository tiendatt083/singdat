import type { PlayerState } from '@singdat/shared';

interface MobileBottomBarProps {
  player: PlayerState;
  queueLength: number;
  isQueueSheetOpen: boolean;
  onControl: (
    action:
      | 'vol_down'
      | 'toggle_play'
      | 'vol_up'
      | 'replay'
      | 'next'
      | 'toggle_fullscreen',
  ) => void;
  onToggleQueueSheet: () => void;
}

/**
 * Thanh điều khiển đáy phong cách Apple Liquid Glass Dock — đồng nhất 100% với TV:
 * 1. Giảm | 2. Dừng/Tiếp tục | 3. Tăng | 4. Phát lại | 5. Qua bài | 6. Thu phóng | 7. Đã chọn
 */
export function MobileBottomBar({
  player,
  queueLength,
  isQueueSheetOpen,
  onControl,
  onToggleQueueSheet,
}: MobileBottomBarProps) {
  const isPlaying = Boolean(player.currentItem && player.status === 'playing');
  const isFullscreen = player.isFullscreen;

  const dockBtnClass =
    'sd-focusable-row relative flex flex-col md:flex-row items-center justify-center gap-0.5 md:gap-2 rounded-full min-h-[48px] md:min-h-[46px] px-1 md:px-4 py-1 text-white select-none bg-transparent hover:bg-white/20 focus-visible:bg-white/22 transition-colors';

  return (
    <nav
      data-testid="mobile-bottom-bar"
      aria-label="Thanh điều khiển TV từ xa"
      className="fixed bottom-0 inset-x-0 z-40 pointer-events-none flex items-center justify-center px-2 md:px-4 pb-[calc(0.65rem+env(safe-area-inset-bottom))]"
    >
      <div
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.08) 48%, rgba(61, 245, 223, 0.14) 100%)',
          backdropFilter: 'blur(18px) saturate(165%)',
          WebkitBackdropFilter: 'blur(18px) saturate(165%)',
          boxShadow:
            'inset 0 1.5px 1px rgba(255, 255, 255, 0.58), inset 0 -1.5px 2px rgba(61, 245, 223, 0.24), 0 16px 36px rgba(5, 20, 30, 0.45)',
        }}
        className="pointer-events-auto relative w-full md:w-auto grid grid-cols-7 md:inline-flex items-center gap-0.5 md:gap-1.5 p-1.5 rounded-full border border-white/35"
      >
        {/* Lớp ánh bóng thủy tinh lỏng phản chiếu nửa trên */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-4 top-0 h-1/2 rounded-full bg-gradient-to-b from-white/20 to-transparent"
        />

        {/* 1. Giảm */}
        <button
          type="button"
          data-testid="mob-ctrl-vol-down"
          onClick={() => onControl('vol_down')}
          className={dockBtnClass}
        >
          <svg
            className="w-5 h-5 md:w-6 md:h-6 text-accent-primary shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="16" y1="12" x2="22" y2="12" />
          </svg>
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            Giảm
          </span>
        </button>

        {/* 2. Dừng / Tiếp tục */}
        <button
          type="button"
          data-testid="mob-ctrl-toggle-play"
          onClick={() => onControl('toggle_play')}
          className={`${dockBtnClass} ${
            player.currentItem && !isPlaying ? 'bg-white/20 text-accent-primary' : ''
          }`}
        >
          {isPlaying ? (
            <svg
              className="w-5 h-5 md:w-6 md:h-6 text-accent-primary shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="4" width="4.5" height="16" rx="1.5" />
              <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg
              className="w-5 h-5 md:w-6 md:h-6 text-accent-live shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M6.5 4.8a1 1 0 0 1 1.52-.85l11.2 7.2a1 1 0 0 1 0 1.7l-11.2 7.2A1 1 0 0 1 6.5 19.2V4.8z" />
            </svg>
          )}
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            {isPlaying ? 'Dừng' : 'Tiếp tục'}
          </span>
        </button>

        {/* 3. Tăng */}
        <button
          type="button"
          data-testid="mob-ctrl-vol-up"
          onClick={() => onControl('vol_up')}
          className={dockBtnClass}
        >
          <svg
            className="w-5 h-5 md:w-6 md:h-6 text-accent-primary shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            <line x1="19" y1="9" x2="19" y2="15" />
            <line x1="16" y1="12" x2="22" y2="12" />
          </svg>
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            Tăng
          </span>
        </button>

        <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/30 mx-0.5 shrink-0" />

        {/* 4. Phát lại */}
        <button
          type="button"
          data-testid="mob-ctrl-replay"
          onClick={() => onControl('replay')}
          className={dockBtnClass}
        >
          <svg
            className="w-5 h-5 md:w-6 md:h-6 text-accent-primary shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
            <path d="M3 3v5h5" />
          </svg>
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            Phát lại
          </span>
        </button>

        {/* 5. Qua bài */}
        <button
          type="button"
          data-testid="mob-ctrl-next"
          onClick={() => onControl('next')}
          className={dockBtnClass}
        >
          <svg
            className="w-5 h-5 md:w-6 md:h-6 text-accent-primary shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4.5 5.6a1 1 0 0 1 1.54-.84l8.96 6.08a1 1 0 0 1 0 1.66l-8.96 6.08a1 1 0 0 1-1.54-.84V5.6z" />
            <rect x="17" y="5" width="2.8" height="14" rx="1.2" />
          </svg>
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            Qua bài
          </span>
        </button>

        <span aria-hidden="true" className="hidden md:block w-px h-6 bg-white/30 mx-0.5 shrink-0" />

        {/* 6. Thu phóng */}
        <button
          type="button"
          data-testid="mob-ctrl-fullscreen"
          onClick={() => onControl('toggle_fullscreen')}
          className={`${dockBtnClass} ${
            isFullscreen ? 'bg-white/22 text-accent-primary' : ''
          }`}
        >
          <svg
            className="w-5 h-5 md:w-6 md:h-6 text-accent-primary shrink-0 drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="15 3 21 3 21 9" />
            <polyline points="9 21 3 21 3 15" />
            <line x1="21" y1="3" x2="14" y2="10" />
            <line x1="3" y1="21" x2="10" y2="14" />
          </svg>
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            Thu phóng
          </span>
        </button>

        {/* 7. Đã chọn */}
        <button
          type="button"
          data-testid="mob-ctrl-queue"
          onClick={onToggleQueueSheet}
          className={`${dockBtnClass} ${isQueueSheetOpen ? 'bg-white/22' : ''}`}
        >
          <svg
            className="w-5 h-5 md:w-6 md:h-6 shrink-0 text-accent-primary drop-shadow-[0_1px_2px_rgba(0,0,0,0.4)]"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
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
          <span className="text-[10px] md:text-[14px] font-semibold leading-tight text-center whitespace-nowrap drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
            Đã chọn
          </span>
          <span
            data-testid="mob-queue-badge"
            className="absolute -top-1 right-0.5 md:static min-w-[20px] md:min-w-[24px] h-5 md:h-6 px-1.5 rounded-full bg-accent-secondary text-white text-[11px] md:text-[13px] font-bold flex items-center justify-center tabular-nums shadow-sm"
          >
            {queueLength}
          </span>
        </button>
      </div>
    </nav>
  );
}
