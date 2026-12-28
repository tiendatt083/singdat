import type { MobileConnectionStatus } from '../hooks/useMobileRoom';
import { SingDatLogo } from './SingDatLogo';

interface MobileHeaderProps {
  roomCode: string;
  connectionStatus: MobileConnectionStatus;
  isHostOnline: boolean;
  onLeaveRoom: () => void;
}

/**
 * Header dính trên cùng (Sticky):
 * Logo SingDat nhỏ + Mã phòng 6 số + trạng thái kết nối + nút đổi phòng.
 */
export function MobileHeader({
  roomCode,
  connectionStatus,
  isHostOnline,
  onLeaveRoom,
}: MobileHeaderProps) {
  const isLive = connectionStatus === 'connected' && isHostOnline;
  const statusLabel =
    connectionStatus === 'reconnecting'
      ? 'Đang kết nối lại...'
      : isHostOnline
        ? 'Đã kết nối TV'
        : 'TV tạm offline';

  return (
    <header
      data-testid="mobile-header"
      className="sticky top-0 z-30 bg-[#122B38]/95 border-b border-surface px-4 lg:px-6 py-2.5"
    >
      <div className="w-full max-w-7xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <SingDatLogo size="sm" showWordmark={false} />

          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-2">
              <SingDatLogo size="sm" showIcon={false} />
              <span
                data-testid="header-room-code"
                className="px-2 py-0.5 rounded-md bg-surface border border-surface text-mobile-caption font-bold text-accent-primary tabular-nums"
              >
                {roomCode}
              </span>
            </div>
          <div className="flex items-center gap-1.5 mt-0.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                isLive
                  ? 'bg-accent-live shadow-glow-live'
                  : connectionStatus === 'reconnecting'
                    ? 'bg-accent-primary'
                    : 'bg-accent-secondary'
              }`}
            />
            <span className="text-[11px] text-ink-secondary truncate">
              {statusLabel}
            </span>
          </div>
        </div>
      </div>

      <button
        type="button"
        data-testid="btn-leave-room"
        onClick={onLeaveRoom}
        className="sd-focusable sd-surface rounded-xl px-3.5 h-9 text-mobile-caption font-semibold text-ink-secondary shrink-0"
      >
        Đổi phòng
      </button>
      </div>
    </header>
  );
}
