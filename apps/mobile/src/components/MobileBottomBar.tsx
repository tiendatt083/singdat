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
 * Thanh điều khiển đáy cố định — KHỚP 1-1 VỚI 7 CHỨC NĂNG CỦA TV:
 * 1. Giảm âm | 2. Dừng/Tiếp tục | 3. Tăng âm | 4. Phát lại | 5. Qua bài | 6. Thu phóng | 7. Đã chọn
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

  const baseBtnClass =
    'sd-focusable relative flex flex-col md:flex-row items-center justify-center gap-1 md:gap-2 rounded-xl min-h-[54px] md:min-h-[48px] px-0.5 md:px-3 py-1.5 bg-surface border border-surface text-ink-primary select-none';

  return (
    <nav
      data-testid="mobile-bottom-bar"
      aria-label="Thanh điều khiển TV từ xa"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#122B38]/95 border-t border-surface px-2 md:px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
    >
      <div className="w-full max-w-4xl mx-auto grid grid-cols-7 gap-1.5 md:gap-2.5">
        {/* 1. Giảm âm */}
        <button
          type="button"
          data-testid="mob-ctrl-vol-down"
          onClick={() => onControl('vol_down')}
          className={baseBtnClass}
        >
          <svg
            className="w-6 h-6 text-accent-primary shrink-0"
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
          <span className="text-[10.5px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            Giảm
          </span>
        </button>

        {/* 2. Dừng / Tiếp tục */}
        <button
          type="button"
          data-testid="mob-ctrl-toggle-play"
          onClick={() => onControl('toggle_play')}
          className={`${baseBtnClass} ${
            player.currentItem && !isPlaying
              ? 'border-accent-primary text-accent-primary'
              : ''
          }`}
        >
          {isPlaying ? (
            <svg
              className="w-5 h-5 text-accent-primary shrink-0"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="4" width="4.5" height="16" rx="1.5" />
              <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" />
            </svg>
          ) : (
            <svg
              className="w-5 h-5 text-accent-live shrink-0"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M6.5 4.8a1 1 0 0 1 1.52-.85l11.2 7.2a1 1 0 0 1 0 1.7l-11.2 7.2A1 1 0 0 1 6.5 19.2V4.8z" />
            </svg>
          )}
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            {isPlaying ? 'Dừng' : 'Tiếp tục'}
          </span>
        </button>

        {/* 3. Tăng âm */}
        <button
          type="button"
          data-testid="mob-ctrl-vol-up"
          onClick={() => onControl('vol_up')}
          className={baseBtnClass}
        >
          <svg
            className="w-6 h-6 text-accent-primary shrink-0"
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
          <span className="text-[10.5px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            Tăng
          </span>
        </button>

        {/* 4. Phát lại */}
        <button
          type="button"
          data-testid="mob-ctrl-replay"
          onClick={() => onControl('replay')}
          className={baseBtnClass}
        >
          <svg
            className="w-5 h-5 text-accent-primary shrink-0"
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
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            Phát lại
          </span>
        </button>

        {/* 5. Qua bài */}
        <button
          type="button"
          data-testid="mob-ctrl-next"
          onClick={() => onControl('next')}
          className={baseBtnClass}
        >
          <svg
            className="w-5 h-5 text-accent-primary shrink-0"
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M4.5 5.6a1 1 0 0 1 1.54-.84l8.96 6.08a1 1 0 0 1 0 1.66l-8.96 6.08a1 1 0 0 1-1.54-.84V5.6z" />
            <rect x="17" y="5" width="2.8" height="14" rx="1.2" />
          </svg>
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            Qua bài
          </span>
        </button>

        {/* 6. Thu phóng (sáng nổi bật khi TV đang Fullscreen) */}
        <button
          type="button"
          data-testid="mob-ctrl-fullscreen"
          onClick={() => onControl('toggle_fullscreen')}
          className={`${baseBtnClass} ${
            isFullscreen
              ? 'bg-accent-primary/25 border-accent-primary shadow-focus-cyan text-accent-primary'
              : ''
          }`}
        >
          <svg
            className="w-5 h-5 text-accent-primary shrink-0"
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
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            Thu phóng
          </span>
        </button>

        {/* 7. Đã chọn (đồng màu với 6 nút còn lại, mở Queue Bottom Sheet) */}
        <button
          type="button"
          data-testid="mob-ctrl-queue"
          onClick={onToggleQueueSheet}
          className={`${baseBtnClass} ${
            isQueueSheetOpen
              ? 'border-accent-primary shadow-focus-cyan'
              : ''
          }`}
        >
          <span
            data-testid="mob-queue-badge"
            className="absolute -top-1.5 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-accent-secondary text-ink-primary text-[11px] font-extrabold flex items-center justify-center tabular-nums"
          >
            {queueLength}
          </span>
          <svg
            className="w-5 h-5 shrink-0 text-accent-primary"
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
          <span className="text-[10px] sm:text-[11px] font-semibold leading-tight text-center whitespace-nowrap">
            Đã chọn
          </span>
        </button>
      </div>
    </nav>
  );
}
