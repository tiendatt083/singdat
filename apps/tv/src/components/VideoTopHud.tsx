import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { buildMobileJoinUrl } from '../lib/mobileUrl';
import { useKaraokeStore } from '../store/useKaraokeStore';
import { SingDatLogo } from './SingDatLogo';

interface VideoTopHudProps {
  isFullscreen: boolean;
}

/**
 * Lớp phủ KTV phía trên khung video (hiển thị cả lúc thu nhỏ và phóng to Fullscreen):
 * 1. Trái: Tên phần mềm "SingDat"
 * 2. Giữa: "Tiếp theo: [Tên bài kế tiếp]" (tự chạy chữ marquee liên tục nếu dài)
 * 3. Phải: Mã QR vào phòng để điện thoại quét trực tiếp ngay khi đang hát
 */
export function VideoTopHud({ isFullscreen }: VideoTopHudProps) {
  const currentSong = useKaraokeStore((s) => s.currentSong);
  const nextItem = useKaraokeStore((s) => s.queue[0] ?? null);
  const roomCode = useKaraokeStore((s) => s.roomCode);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [shouldMarquee, setShouldMarquee] = useState(false);

  const marqueeBoxRef = useRef<HTMLDivElement | null>(null);
  const marqueeMeasureRef = useRef<HTMLSpanElement | null>(null);

  const joinUrl = buildMobileJoinUrl(roomCode);
  const currentTitle = currentSong?.song.title ?? '';
  const nextTitle = nextItem ? nextItem.song.title : 'Chưa có bài trong hàng chờ';
  const nextLabelText = currentTitle
    ? `Đang phát: ${currentTitle} - Tiếp theo: ${nextTitle}`
    : `Tiếp theo: ${nextTitle}`;

  // Sinh mã QR nhẹ & sắc nét mỗi khi roomCode thay đổi
  useEffect(() => {
    let active = true;
    QRCode.toDataURL(joinUrl, {
      width: 220,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#122B38',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [joinUrl]);

  // Kiểm tra tràn chữ để bật chạy marquee liên tục cho tên bài tiếp theo
  useEffect(() => {
    const checkOverflow = () => {
      const box = marqueeBoxRef.current;
      const textEl = marqueeMeasureRef.current;
      if (!box || !textEl) return;
      setShouldMarquee(textEl.scrollWidth > box.clientWidth + 4);
    };

    checkOverflow();
    const raf = window.requestAnimationFrame(checkOverflow);
    window.addEventListener('resize', checkOverflow);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener('resize', checkOverflow);
    };
  }, [nextLabelText, isFullscreen]);

  return (
    <div
      data-testid="video-top-hud"
      className={`absolute top-0 inset-x-0 z-20 pointer-events-none select-none bg-gradient-to-b from-[#122B38]/65 via-[#122B38]/25 to-transparent flex items-start justify-between ${
        isFullscreen ? 'px-7 pt-5 pb-12 space-x-6' : 'px-3.5 pt-2.5 pb-7 space-x-3'
      }`}
    >
      {/* 1. Trái: Logo SingDat (to rõ, trong suốt không viền/khung) */}
      <div
        className={`shrink-0 flex items-center opacity-95 drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
          isFullscreen ? 'pt-1' : 'pt-0.5'
        }`}
      >
        <SingDatLogo size={isFullscreen ? 'hud-fullscreen' : 'hud'} />
      </div>

      {/* 2. Giữa: Tiếp theo: [Tên bài hát kế tiếp] (to rõ, trong suốt không viền/khung, chạy chữ nếu dài) */}
      <div
        className={`flex-1 min-w-0 flex items-center ${
          isFullscreen ? 'pt-2.5' : 'pt-1'
        }`}
      >
        <div
          ref={marqueeBoxRef}
          className="sd-marquee-viewport w-full min-w-0 relative drop-shadow-[0_2px_6px_rgba(0,0,0,0.85)]"
        >
          <span
            ref={marqueeMeasureRef}
            aria-hidden="true"
            className={`invisible absolute whitespace-nowrap font-semibold ${
              isFullscreen ? 'text-[28px] xl:text-[32px]' : 'text-[15px] xl:text-[18px]'
            }`}
          >
            {nextLabelText}
          </span>

          {shouldMarquee ? (
            <div
              className={`sd-marquee-track font-semibold ${
                isFullscreen ? 'text-[28px] xl:text-[32px]' : 'text-[15px] xl:text-[18px]'
              }`}
            >
              <span className={nextItem ? 'text-white/95' : 'text-white/70'}>
                {nextLabelText}
              </span>
              <span
                aria-hidden="true"
                className={nextItem ? 'text-white/95' : 'text-white/70'}
              >
                {nextLabelText}
              </span>
            </div>
          ) : (
            <span
              className={`block truncate font-semibold ${
                isFullscreen ? 'text-[28px] xl:text-[32px]' : 'text-[15px] xl:text-[18px]'
              } ${nextItem ? 'text-white/95' : 'text-white/70'}`}
            >
              {nextLabelText}
            </span>
          )}
        </div>
      </div>

      {/* 3. Phải: Mã QR vào phòng quét trực tiếp */}
      <div
        className={`shrink-0 rounded-xl bg-white flex flex-col items-center justify-center shadow-lg ${
          isFullscreen ? 'p-2' : 'p-1'
        }`}
      >
        {qrDataUrl ? (
          <img
            src={qrDataUrl}
            alt={`QR phòng ${roomCode ?? ''}`}
            className={
              isFullscreen
                ? 'w-24 h-24 xl:w-28 xl:h-28 object-contain'
                : 'w-12 h-12 xl:w-14 xl:h-14 object-contain'
            }
          />
        ) : (
          <div
            className={
              isFullscreen
                ? 'w-24 h-24 xl:w-28 xl:h-28 bg-slate-200 rounded'
                : 'w-12 h-12 xl:w-14 xl:h-14 bg-slate-200 rounded'
            }
          />
        )}
        {roomCode && (
          <span
            className={`font-extrabold text-[#122B38] tabular-nums leading-none ${
              isFullscreen ? 'text-[15px] mt-1 tracking-wider' : 'text-[10px] mt-0.5 tracking-wide'
            }`}
          >
            {roomCode}
          </span>
        )}
      </div>
    </div>
  );
}
