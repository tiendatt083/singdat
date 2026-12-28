import { useEffect, useRef, useState } from 'react';
import { useKaraokeStore } from '../store/useKaraokeStore';
import { SingDatLogo } from './SingDatLogo';

/**
 * Thanh trên cùng (Top Bar):
 * - Trái: Logo SingDat (Cyan/Magenta) + Marquee "Đang phát: ..." + Thanh âm lượng mini.
 * - Phải: Nút Kết nối điện thoại (QR) kèm chấm trạng thái xanh/xám + mã phòng 6 số thu gọn.
 */
export function TopBar() {
  const currentSong = useKaraokeStore((s) => s.currentSong);
  const volume = useKaraokeStore((s) => s.volume);
  const roomCode = useKaraokeStore((s) => s.roomCode);
  const connectionStatus = useKaraokeStore((s) => s.connectionStatus);
  const connectedDevicesCount = useKaraokeStore((s) => s.connectedDevicesCount);
  const setQrModalOpen = useKaraokeStore((s) => s.setQrModalOpen);

  const marqueeContainerRef = useRef<HTMLDivElement | null>(null);
  const marqueeMeasureRef = useRef<HTMLSpanElement | null>(null);
  const [shouldMarquee, setShouldMarquee] = useState(false);

  const nowPlayingText = currentSong
    ? `Đang phát: ${currentSong.song.title}`
    : 'Chưa có bài hát đang phát — Chọn bài bên trái hoặc gõ tìm kiếm';

  useEffect(() => {
    const checkOverflow = () => {
      const container = marqueeContainerRef.current;
      const textEl = marqueeMeasureRef.current;
      if (!container || !textEl) return;
      setShouldMarquee(textEl.scrollWidth > container.clientWidth + 8);
    };

    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [nowPlayingText]);

  const statusDotClass =
    connectionStatus === 'online'
      ? 'bg-accent-live shadow-glow-live'
      : connectionStatus === 'connecting'
        ? 'bg-accent-primary'
        : 'bg-ink-secondary/60';

  return (
    <header
      data-tv-zone="topbar"
      className="h-14 xl:h-16 shrink-0 flex items-center justify-between gap-5 px-1"
    >
      {/* Bên trái: Logo SingDat + Dòng chữ "Đang phát: ..." thoáng rộng */}
      <div className="flex items-center gap-4 xl:gap-5 min-w-0 flex-1">
        {/* Logo SingDat cao cấp đồng nhất với icon phần mềm */}
        <SingDatLogo size="md" />

        {/* Dòng chữ "Đang phát: ..." hiển thị tự nhiên không khung/viền, tự chạy marquee khi dài */}
        <div
          ref={marqueeContainerRef}
          className="sd-marquee-viewport flex-1 min-w-0 relative px-1"
        >
          {/* Đo chiều rộng thật để chỉ chạy marquee khi thực sự dài */}
          <span
            ref={marqueeMeasureRef}
            aria-hidden="true"
            className="invisible absolute whitespace-nowrap text-tv-body font-normal"
          >
            {nowPlayingText}
          </span>

          {shouldMarquee ? (
            <div className="sd-marquee-track text-tv-body font-normal">
              <span
                className={
                  currentSong ? 'text-ink-primary' : 'text-ink-secondary'
                }
              >
                {nowPlayingText}
              </span>
              <span
                aria-hidden="true"
                className={
                  currentSong ? 'text-ink-primary' : 'text-ink-secondary'
                }
              >
                {nowPlayingText}
              </span>
            </div>
          ) : (
            <span
              className={`block truncate text-tv-body font-normal ${
                currentSong ? 'text-ink-primary' : 'text-ink-secondary'
              }`}
            >
              {nowPlayingText}
            </span>
          )}
        </div>
      </div>

      {/* Bên phải: Âm lượng tinh gọn (không khung viền) + Nút Kết nối điện thoại (QR) */}
      <div className="flex items-center gap-4 shrink-0">
        <div
          data-testid="topbar-volume"
          className="flex items-center gap-2.5 text-ink-secondary select-none pr-1"
          aria-label={`Âm lượng ${volume}%`}
        >
          <svg
            className="w-5 h-5 text-accent-primary shrink-0"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            {volume > 0 ? (
              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
            ) : (
              <line x1="22" y1="9" x2="16" y2="15" />
            )}
          </svg>
          <div className="w-16 h-1.5 rounded-full bg-white/15 overflow-hidden shrink-0">
            <div
              style={{
                transform: `scaleX(${Math.max(0, Math.min(1, volume / 100))})`,
              }}
              className="h-full w-full origin-left bg-accent-primary transition-transform duration-focus ease-focus"
            />
          </div>
          <span className="text-[14px] font-medium text-ink-secondary min-w-[38px] text-right tabular-nums shrink-0">
            {volume}%
          </span>
        </div>

        <button
          type="button"
          data-tv-focusable="true"
          data-tv-id="topbar-qr"
          data-testid="btn-open-qr"
          onClick={() => setQrModalOpen(true)}
          className="sd-focusable sd-surface rounded-xl px-4 py-2 flex items-center gap-3 shrink-0"
        >
        <span className={`w-3 h-3 rounded-full shrink-0 ${statusDotClass}`} />
        <div className="text-left leading-tight">
          <div className="text-tv-caption font-semibold text-ink-primary flex items-center gap-2">
            <span>
              {roomCode ? `Phòng: ${roomCode}` : 'Kết nối điện thoại'}
            </span>
            {connectedDevicesCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-accent-live/20 text-accent-live text-[13px] font-bold">
                {connectedDevicesCount} ĐT
              </span>
            )}
          </div>
          <div className="text-[13px] text-ink-secondary">
            {connectionStatus === 'online'
              ? 'Quét QR chọn bài'
              : connectionStatus === 'connecting'
                ? 'Đang kết nối server...'
                : 'TV độc lập (Offline)'}
          </div>
        </div>
        <svg
          className="w-6 h-6 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <rect x="3" y="3" width="7" height="7" rx="1" />
          <rect x="14" y="3" width="7" height="7" rx="1" />
          <rect x="3" y="14" width="7" height="7" rx="1" />
          <path d="M14 14h3v3h-3zM19 14h2v2h-2zM14 19h2v2h-2zM18 18h3v3h-3z" />
        </svg>
        </button>
      </div>
    </header>
  );
}
