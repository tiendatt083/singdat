import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { buildMobileJoinUrl } from '../lib/mobileUrl';
import { useKaraokeStore } from '../store/useKaraokeStore';

function formatSpacedRoomCode(roomCode: string | null): string {
  if (!roomCode) return '--- ---';
  return `${roomCode.slice(0, 3)} ${roomCode.slice(3)}`;
}

/**
 * Modal QR tối giản: chỉ hiển thị mã QR + mã phòng 6 số + đường link + nút Đóng.
 */
export function QrModal() {
  const isQrModalOpen = useKaraokeStore((s) => s.isQrModalOpen);
  const roomCode = useKaraokeStore((s) => s.roomCode);
  const setQrModalOpen = useKaraokeStore((s) => s.setQrModalOpen);

  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const joinUrl = buildMobileJoinUrl(roomCode);

  useEffect(() => {
    if (!isQrModalOpen) return;
    let active = true;

    QRCode.toDataURL(joinUrl, {
      width: 320,
      margin: 2,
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
  }, [isQrModalOpen, joinUrl]);

  if (!isQrModalOpen) return null;

  return (
    <div
      data-tv-modal="qr"
      data-testid="qr-modal"
      role="dialog"
      aria-modal="true"
      aria-label="Mã QR kết nối phòng"
      className="fixed inset-0 z-[70] bg-[#122B38]/90 flex items-center justify-center p-6"
      onClick={() => setQrModalOpen(false)}
    >
      <div
        className="sd-panel-enter rounded-3xl bg-surface-elevated border-2 border-accent-primary/60 shadow-focus-cyan max-w-[700px] w-full p-6 xl:p-7 flex flex-row items-center space-x-6"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cột trái: Mã QR to rõ trên nền trắng tương phản cao */}
        <div className="bg-white rounded-2xl p-3.5 shrink-0 flex items-center justify-center w-60 h-60 xl:w-64 xl:h-64">
          {qrDataUrl ? (
            <img
              src={qrDataUrl}
              alt={`Mã QR phòng ${roomCode ?? ''}`}
              className="w-full h-full object-contain"
            />
          ) : (
            <span className="text-[#122B38] font-semibold text-base">
              Đang tạo mã QR...
            </span>
          )}
        </div>

        {/* Cột phải: Mã phòng + Link + nút Đóng */}
        <div className="flex-1 min-w-0 flex flex-col space-y-4 text-left w-full">
          <div className="sd-surface rounded-2xl px-5 py-4 flex flex-col space-y-1.5">
            <span className="text-tv-caption text-ink-secondary">Mã phòng</span>
            <span
              data-testid="qr-modal-room-code"
              className="text-[40px] xl:text-[48px] leading-none font-extrabold tracking-[0.14em] text-accent-primary tabular-nums whitespace-nowrap"
            >
              {formatSpacedRoomCode(roomCode)}
            </span>
          </div>

          <p className="text-[16px] xl:text-[18px] text-ink-primary whitespace-nowrap font-medium px-1">
            {joinUrl.replace(/^https?:\/\//i, '')}
          </p>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              data-tv-focusable="true"
              data-tv-default-focus="true"
              data-testid="btn-close-qr"
              onClick={() => setQrModalOpen(false)}
              className="sd-focusable rounded-xl px-7 py-2.5 bg-accent-primary/20 border border-accent-primary text-accent-primary text-tv-body font-semibold"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
