import type { PlayerState } from '@singdat/shared';

interface NowPlayingCardProps {
  player: PlayerState;
}

/**
 * Thẻ "Đang phát trên TV":
 * Hiện thumbnail nhỏ, tên bài đang phát và mức âm lượng hiện tại (volume%) đồng bộ từ TV.
 */
export function NowPlayingCard({ player }: NowPlayingCardProps) {
  const current = player.currentItem;
  const isPlaying = Boolean(current && player.status === 'playing');
  const isPaused = Boolean(current && player.status === 'paused');

  return (
    <section
      data-testid="now-playing-card"
      aria-label="Đang phát trên TV"
      className="sd-surface rounded-2xl p-3 flex items-center gap-3"
    >
      {/* Thumbnail nhỏ hoặc biểu tượng SingDat khi đang chờ */}
      {current ? (
        <div className="relative w-20 aspect-video rounded-xl overflow-hidden bg-[#122B38] shrink-0">
          <img
            src={current.song.thumbnail}
            alt={current.song.title}
            className="w-full h-full object-cover"
          />
          <span
            className={`absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full ${
              isPlaying ? 'bg-accent-live shadow-glow-live' : 'bg-accent-secondary'
            }`}
          />
        </div>
      ) : (
        <div className="w-20 aspect-video rounded-xl bg-singdat-base border border-surface flex items-center justify-center shrink-0">
          <span className="text-mobile-caption font-extrabold text-accent-primary">
            SingDat
          </span>
        </div>
      )}

      {/* Thông tin bài hát & thanh mức âm lượng TV */}
      <div className="min-w-0 flex-1 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <span
            className={`text-[11px] font-bold uppercase tracking-wider ${
              isPlaying
                ? 'text-accent-live'
                : isPaused
                  ? 'text-accent-secondary'
                  : 'text-ink-secondary'
            }`}
          >
            {isPlaying
              ? 'Đang phát trên TV'
              : isPaused
                ? 'Đang tạm dừng trên TV'
                : 'TV đang chờ chọn bài'}
          </span>

          {/* Mức âm lượng đồng bộ từ TV */}
          <span
            data-testid="mobile-volume-display"
            className="flex items-center gap-1 text-mobile-caption font-bold text-accent-primary tabular-nums shrink-0"
          >
            <svg
              className="w-3.5 h-3.5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            </svg>
            {player.volume}%
          </span>
        </div>

        <p className="text-mobile-title text-ink-primary font-semibold truncate">
          {current ? current.song.title : 'Chọn một bài bên dưới để hát ngay'}
        </p>

        {/* Thanh mức âm lượng trực quan */}
        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden mt-0.5">
          <div
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, player.volume / 100))})` }}
            className="h-full w-full origin-left bg-accent-primary transition-transform duration-focus ease-focus"
          />
        </div>
      </div>
    </section>
  );
}
