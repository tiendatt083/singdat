import { useEffect } from 'react';
import { BottomControlBar } from './components/BottomControlBar';
import { CleanYouTubePlayer } from './components/CleanYouTubePlayer';
import { QrModal } from './components/QrModal';
import { QueuePanel } from './components/QueuePanel';
import { SongBrowserPanel } from './components/SongBrowserPanel';
import { TopBar } from './components/TopBar';
import { TvViewportScaler } from './components/TvViewportScaler';
import { VirtualKeyboard } from './components/VirtualKeyboard';
import { useSpatialNavigation } from './hooks/useSpatialNavigation';
import { tvSocketBridge } from './services/tvSocketBridge';
import { useKaraokeStore } from './store/useKaraokeStore';

/**
 * Giao diện chính SingDat Smart TV (tỷ lệ 16:9 chuẩn 1920×1080, co giãn mượt mọi màn hình 16:9).
 * Vào thẳng màn hình hát karaoke — không màn hình chào, không nút Trang chủ.
 */
export function App() {
  const rightPanelMode = useKaraokeStore((s) => s.rightPanelMode);
  const toastMessage = useKaraokeStore((s) => s.toastMessage);

  // Kích hoạt điều hướng Remote TV Samsung (D-Pad, Enter, Back, phím cứng Tizen)
  useSpatialNavigation();

  // Khởi động cầu nối Socket.IO tách rời store (tự đánh thức server, không chặn khi offline)
  useEffect(() => {
    tvSocketBridge.start();
    return () => {
      tvSocketBridge.stop();
    };
  }, []);

  const toastBorderClass =
    toastMessage?.tone === 'priority'
      ? 'border-accent-secondary shadow-glow-magenta'
      : toastMessage?.tone === 'warning'
        ? 'border-amber-400'
        : 'border-accent-primary shadow-focus-cyan';

  return (
    <TvViewportScaler>
      <div className="w-full h-full overflow-hidden select-none flex flex-col p-5 space-y-3.5">
        {/* Toast thông báo thêm bài: trượt mượt 200ms, tự ẩn sau 2200ms */}
        {toastMessage && (
          <div
            role="status"
            aria-live="polite"
            className="fixed top-6 left-1/2 -translate-x-1/2 z-[80] pointer-events-none max-w-2xl"
          >
            <div
              key={toastMessage.id}
              data-testid="tv-toast"
              className={`sd-toast-enter rounded-2xl bg-surface-elevated border-2 px-6 py-3 ${toastBorderClass}`}
            >
              <p className="text-tv-body font-semibold text-ink-primary truncate">
                {toastMessage.text}
              </p>
            </div>
          </div>
        )}

        {/* 1. Thanh trên cùng (Top Bar) */}
        <TopBar />

        {/* 2 & 3. Khu vực chính: Cột trái tự mở rộng hết chiều ngang + Cột phải giữ tỉ lệ tối ưu */}
        <main className="flex-1 min-h-0 flex space-x-5">
          {/* Cột trái (không dùng overflow-hidden ở ngoài để viền focus của 5 tab không bị cắt góc) */}
          <div className="flex-1 min-w-0 h-full">
            <SongBrowserPanel />
          </div>

          {/* Cột phải (40%, tối đa 780px; chừa khoảng pb-20 phía dưới để thanh Dock nổi không che bàn phím/hàng chờ) */}
          <aside className="w-[40%] max-w-[780px] shrink-0 min-w-0 h-full pb-20 flex flex-col space-y-3.5">
            {/* Nửa trên: Trình phát YouTube sạch ngang bằng 100% khung Bàn phím / Hàng chờ */}
            <div className="shrink-0 w-full">
              <CleanYouTubePlayer className="w-full" />
            </div>

            {/* Nửa dưới: Chuyển đổi mượt 220ms giữa Bàn phím ảo <-> Hàng chờ */}
            <div className="flex-1 min-h-0 overflow-hidden">
              {rightPanelMode === 'keyboard' ? (
                <VirtualKeyboard key="panel-keyboard" />
              ) : (
                <QueuePanel key="panel-queue" />
              )}
            </div>
          </aside>
        </main>

        {/* 4. Thanh điều khiển đáy màn hình (ĐÚNG 7 NÚT) */}
        <BottomControlBar />

        {/* Modal QR Kết nối điện thoại */}
        <QrModal />
      </div>
    </TvViewportScaler>
  );
}

export default App;
