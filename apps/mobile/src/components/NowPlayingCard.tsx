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
      className="sd-surface rounded-2xl p-2 lg:p-3 flex items-center gap-2.5 lg:gap-3"
    >
      {/* Thumbnail nhỏ hoặc biểu tượng SingDat khi đang chờ */}
      {current ? (
        <div className="relative w-16 lg:w-20 aspect-video rounded-xl overflow-hidden bg-[#122B38] shrink-0">
          <img
            src={current.song.thumbnail}
            alt={current.song.title}
            className="w-full h-full object-cover"
          />
          <span
            className={`absolute bottom-1 right-1 w-2 h-2 lg:w-2.5 lg:h-2.5 rounded-full ${
              isPlaying ? 'bg-accent-live shadow-glow-live' : 'bg-accent-secondary'
            }`}
          />
        </div>
      ) : (
        <div className="w-16 lg:w-20 aspect-video rounded-xl bg-singdat-base border border-surface flex items-center justify-center shrink-0">
          <span className="text-[11px] lg:text-mobile-caption font-extrabold text-accent-primary">
            SingDat
          </span>
        </div>
      )}

      {/* Thông tin bài đang phát */}
      <div className="min-w-0 flex-1 flex flex-col gap-0.5">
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

        <p className="text-mobile-title text-ink-primary font-semibold truncate">
          {current ? current.song.title : 'Chọn một bài bên dưới để hát ngay'}
        </p>
      </div>
    </section>
  );
}
