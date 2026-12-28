import { useState } from 'react';
import { createInitialPlayerState } from '@singdat/shared';
import { JoinRoomScreen } from './components/JoinRoomScreen';
import { MobileBottomBar } from './components/MobileBottomBar';
import { MobileHeader } from './components/MobileHeader';
import { MobileSongBrowser } from './components/MobileSongBrowser';
import { NowPlayingCard } from './components/NowPlayingCard';
import { QueueBottomSheet, QueueListContent } from './components/QueueBottomSheet';
import { useMobileRoom } from './hooks/useMobileRoom';
import { parseRoomCodeFromLocation } from './utils/routing';

const FALLBACK_PLAYER = createInitialPlayerState();

/**
 * SingDat Remote (apps/mobile) — Web điều khiển & chọn bài đa thiết bị (Responsive):
 * - Điện thoại (< 768px): 1 cột dọc tối ưu thao tác 1 tay + Bottom Sheet Hàng chờ.
 * - iPad / Tablet (768–1023px): Lưới bài hát 2 cột rộng thoáng + thanh đáy 7 nút ngang.
 * - Laptop / Desktop (>= 1024px): Bố cục 2 cột (Trái: Tìm kiếm + Lưới 2–3 cột; Phải: Đang phát + Hàng chờ cố định).
 */
export function App() {
  const {
    roomCode,
    roomState,
    connectionStatus,
    isJoining,
    joinError,
    toast,
    setJoinError,
    joinRoom,
    leaveRoom,
    sendAddSong,
    sendPrioritizeQueueItem,
    sendPlayNowQueueItem,
    sendMoveQueueItem,
    sendRemoveQueueItem,
    sendControl,
    showToast,
  } = useMobileRoom();

  const [isQueueSheetOpen, setIsQueueSheetOpen] = useState(false);

  const initialCodeFromUrl = parseRoomCodeFromLocation() ?? '';

  if (!roomCode) {
    return (
      <JoinRoomScreen
        initialCode={initialCodeFromUrl}
        isJoining={isJoining}
        error={joinError}
        onClearError={() => setJoinError(null)}
        onJoin={joinRoom}
      />
    );
  }

  const player = roomState?.player ?? FALLBACK_PLAYER;
  const queue = roomState?.queue ?? [];
  const isHostOnline = roomState?.isHostOnline ?? true;

  const toastBorderClass =
    toast?.tone === 'priority'
      ? 'border-accent-secondary shadow-glow-magenta'
      : toast?.tone === 'warning'
        ? 'border-amber-400'
        : 'border-accent-primary shadow-focus-cyan';

  return (
    <div className="min-h-screen w-full bg-singdat-base text-ink-primary flex flex-col">
      {/* Toast nổi giữa phía trên (trượt mượt 200ms, tự ẩn 2200ms) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[60] pointer-events-none w-[calc(100%-2rem)] max-w-md"
        >
          <div
            key={toast.id}
            data-testid="mobile-toast"
            className={`sd-toast-enter rounded-2xl bg-surface-elevated border-2 px-4 py-2.5 text-center ${toastBorderClass}`}
          >
            <p className="text-mobile-body font-semibold text-ink-primary truncate">
              {toast.message}
            </p>
          </div>
        </div>
      )}

      {/* Header dính trên cùng */}
      <MobileHeader
        roomCode={roomCode}
        connectionStatus={connectionStatus}
        isHostOnline={isHostOnline}
        onLeaveRoom={() => {
          setIsQueueSheetOpen(false);
          leaveRoom();
        }}
      />

      {/* Nội dung tự co giãn theo thiết bị (Mobile 1 cột / iPad lưới 2 cột / Laptop 2 cột lớn + Hàng chờ luôn mở) */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3.5 md:px-6 pt-3.5 md:pt-5 pb-24 md:pb-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6 items-start">
          {/* Trên Mobile & iPad hiện Đang phát ở trên cùng; trên Laptop dời sang cột phải */}
          <div className="lg:hidden">
            <NowPlayingCard player={player} />
          </div>

          {/* Cột chính: Tìm kiếm + 5 Tab + Lưới bài hát */}
          <div className="lg:col-span-8 min-w-0">
            <MobileSongBrowser
              onSelectSong={(song) => sendAddSong(song, false)}
              onPrioritizeSong={(song) => sendAddSong(song, true)}
              onNotify={showToast}
            />
          </div>

          {/* Cột phải trên Laptop/Desktop: Đang phát trên TV + Hàng chờ trực tiếp luôn hiển thị */}
          <aside className="hidden lg:flex lg:col-span-4 flex-col gap-4 sticky top-[76px] max-h-[calc(100vh-160px)]">
            <NowPlayingCard player={player} />

            <section className="sd-surface rounded-2xl p-4 flex flex-col gap-3 min-h-0 flex-1 overflow-hidden">
              <div className="flex items-center gap-2 shrink-0">
                <h2 className="text-mobile-heading text-ink-primary font-bold">
                  Hàng chờ
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-accent-secondary text-ink-primary text-mobile-caption font-bold tabular-nums">
                  {queue.length}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto pr-1">
                <QueueListContent
                  queue={queue}
                  onPlayNow={(queueId, title) => sendPlayNowQueueItem(queueId, title)}
                  onPrioritize={(queueId, title) => sendPrioritizeQueueItem(queueId, title)}
                  onMove={(queueId, toIndex) => sendMoveQueueItem(queueId, toIndex)}
                  onRemove={(queueId, title) => sendRemoveQueueItem(queueId, title)}
                />
              </div>
            </section>
          </aside>
        </div>
      </main>

      {/* Thanh điều khiển đáy cố định (khớp 1-1 với 7 nút TV, tự giãn ngang trên Tablet/Laptop) */}
      <MobileBottomBar
        player={player}
        queueLength={queue.length}
        isQueueSheetOpen={isQueueSheetOpen}
        onControl={sendControl}
        onToggleQueueSheet={() => setIsQueueSheetOpen((prev) => !prev)}
      />

      {/* Bottom Sheet Hàng chờ cho Điện thoại / iPad (trên Laptop cũng mở được nếu bấm nút Đã chọn) */}
      <QueueBottomSheet
        isOpen={isQueueSheetOpen}
        queue={queue}
        onClose={() => setIsQueueSheetOpen(false)}
        onPlayNow={(queueId, title) => sendPlayNowQueueItem(queueId, title)}
        onPrioritize={(queueId, title) => sendPrioritizeQueueItem(queueId, title)}
        onMove={(queueId, toIndex) => sendMoveQueueItem(queueId, toIndex)}
        onRemove={(queueId, title) => sendRemoveQueueItem(queueId, title)}
      />
    </div>
  );
}

export default App;
