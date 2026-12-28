import { useState } from 'react';
import { useKaraokeStore } from '../store/useKaraokeStore';

/**
 * Bảng "Hàng chờ" hiển thị thay thế vị trí bàn phím ảo (chuyển mượt 220ms).
 * - Gọn gàng tối đa: chỉ hiển thị tên bài hát (không số thứ tự, không ảnh, không dòng "Smart TV").
 * - Nút 3 gạch ngang (≡) bên trái để nhấn OK giữ -> Lên/Xuống đổi vị trí -> OK thả (hỗ trợ cả kéo thả chuột).
 * - 3 nút thao tác bên phải đúng thứ tự: Ưu tiên | Icon Phát | Icon thùng rác.
 */
export function QueuePanel() {
  const queue = useKaraokeStore((s) => s.queue);
  const grabbedQueueId = useKaraokeStore((s) => s.grabbedQueueId);
  const prioritizeSong = useKaraokeStore((s) => s.prioritizeSong);
  const playQueueItemNow = useKaraokeStore((s) => s.playQueueItemNow);
  const moveQueueItem = useKaraokeStore((s) => s.moveQueueItem);
  const removeFromQueue = useKaraokeStore((s) => s.removeFromQueue);
  const setGrabbedQueueId = useKaraokeStore((s) => s.setGrabbedQueueId);

  const [draggingId, setDraggingId] = useState<string | null>(null);

  const handleToggleGrab = (queueId: string) => {
    setGrabbedQueueId(grabbedQueueId === queueId ? null : queueId);
  };

  return (
    <div
      data-tv-zone="queue"
      data-testid="queue-panel"
      className="sd-panel-enter sd-surface rounded-2xl p-3 xl:p-3.5 flex flex-col space-y-2 h-full min-h-0"
    >
      {/* Tiêu đề Hàng chờ */}
      <div className="flex items-center justify-between space-x-2.5 shrink-0">
        <div className="flex items-center space-x-2 min-w-0">
          <h2 className="text-tv-title text-ink-primary font-bold shrink-0">
            Hàng chờ
          </h2>
          <span className="px-2.5 py-0.5 rounded-full bg-accent-secondary text-ink-primary text-tv-caption font-bold tabular-nums shrink-0">
            {queue.length}
          </span>
          {grabbedQueueId && (
            <span className="px-2.5 py-0.5 rounded-full bg-accent-primary/20 border border-accent-primary text-accent-primary text-[12px] xl:text-[13px] font-semibold truncate">
              ▲ ▼ Đổi thứ tự • OK để thả
            </span>
          )}
        </div>
      </div>

      {/* Nội dung Hàng chờ hoặc trạng thái trống */}
      {queue.length === 0 ? (
        <div
          data-testid="queue-empty"
          className="flex-1 flex flex-col items-center justify-center space-y-2 text-center px-6"
        >
          <p className="text-tv-title text-ink-primary">
            Hàng chờ đang trống
          </p>
          <p className="text-tv-body text-ink-secondary">
            Chọn thêm bài bên trái hoặc từ điện thoại để xếp vào hàng chờ.
          </p>
        </div>
      ) : (
        <div
          data-tv-scroll-container="true"
          className="flex-1 min-h-0 overflow-y-auto sd-tv-scroll flex flex-col space-y-1.5 px-1 py-0.5"
        >
          {queue.map((item, idx) => {
            const isGrabbed = grabbedQueueId === item.queueId;
            return (
              <div
                key={item.queueId}
                data-testid={`queue-row-${idx}`}
                draggable
                onDragStart={() => setDraggingId(item.queueId)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (draggingId && draggingId !== item.queueId) {
                    moveQueueItem(draggingId, idx);
                  }
                }}
                onDragEnd={() => setDraggingId(null)}
                className={`rounded-xl px-1.5 py-1.5 flex items-center space-x-2 shrink-0 transition-transform duration-focus ease-focus ${
                  isGrabbed
                    ? 'bg-accent-primary/15 border-2 border-accent-primary shadow-focus-cyan scale-[1.01]'
                    : 'sd-surface'
                }`}
              >
                {/* Nút 3 gạch ngang (≡) để giữ & di chuyển thứ tự bài bằng Remote Lên/Xuống */}
                <button
                  type="button"
                  data-tv-focusable="true"
                  data-tv-queue-row={idx}
                  data-tv-queue-col="0"
                  data-tv-id={`queue-drag-${item.queueId}`}
                  data-testid={`queue-drag-${idx}`}
                  aria-pressed={isGrabbed}
                  title={
                    isGrabbed
                      ? 'Nhấn Lên/Xuống để đổi thứ tự, nhấn OK để thả'
                      : 'Nhấn OK để giữ và đổi thứ tự bài'
                  }
                  onClick={() => handleToggleGrab(item.queueId)}
                  className={`sd-focusable w-8 h-8 rounded-lg flex items-center justify-center shrink-0 cursor-grab active:cursor-grabbing ${
                    isGrabbed
                      ? 'bg-accent-primary text-[#122B38]'
                      : 'sd-surface text-ink-secondary'
                  }`}
                >
                  <svg
                    className="w-4 h-4"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    aria-hidden="true"
                  >
                    <line x1="4" y1="7" x2="20" y2="7" />
                    <line x1="4" y1="12" x2="20" y2="12" />
                    <line x1="4" y1="17" x2="20" y2="17" />
                  </svg>
                </button>

                {/* Chỉ hiển thị tên bài hát cỡ chữ to rõ hơn, giữ nguyên chiều cao dòng */}
                <p className="min-w-0 flex-1 text-[17px] xl:text-[19px] leading-tight font-semibold text-ink-primary truncate">
                  {item.song.title}
                </p>

                {/* 3 nút thao tác gọn bằng icon: Sao Ưu tiên | Icon Phát | Icon thùng rác */}
                <div className="flex items-center space-x-1.5 shrink-0">
                  <button
                    type="button"
                    data-tv-focusable="true"
                    data-tv-queue-row={idx}
                    data-tv-queue-col="1"
                    data-tv-id={`queue-prio-${item.queueId}`}
                    data-testid={`queue-prio-${idx}`}
                    disabled={idx === 0}
                    aria-label={`Ưu tiên bài ${item.song.title}`}
                    title="Ưu tiên lên đầu"
                    onClick={() => prioritizeSong(item.queueId)}
                    className="sd-focusable rounded-lg w-8 h-8 bg-accent-primary/15 border border-accent-primary/50 flex items-center justify-center text-accent-primary shrink-0 disabled:opacity-30 disabled:pointer-events-none"
                  >
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M12 2.6l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.5l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.6z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    data-tv-queue-row={idx}
                    data-tv-queue-col="2"
                    data-tv-id={`queue-playnow-${item.queueId}`}
                    data-testid={`queue-playnow-${idx}`}
                    aria-label={`Phát ngay ${item.song.title}`}
                    title="Phát ngay"
                    onClick={() => playQueueItemNow(item.queueId)}
                    className="sd-focusable rounded-lg w-8 h-8 bg-white/12 border border-white/25 flex items-center justify-center text-white shrink-0"
                  >
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="currentColor"
                      aria-hidden="true"
                    >
                      <path d="M7 5.2a1 1 0 0 1 1.52-.85l10.5 6.8a1 1 0 0 1 0 1.7l-10.5 6.8A1 1 0 0 1 7 18.8V5.2z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    data-tv-focusable="true"
                    data-tv-queue-row={idx}
                    data-tv-queue-col="3"
                    data-tv-id={`queue-del-${item.queueId}`}
                    data-testid={`queue-del-${idx}`}
                    aria-label={`Xóa ${item.song.title}`}
                    title="Xóa khỏi hàng chờ"
                    onClick={() => removeFromQueue(item.queueId)}
                    className="sd-focusable rounded-lg w-8 h-8 bg-white/8 border border-white/15 flex items-center justify-center text-ink-secondary hover:text-accent-secondary shrink-0"
                  >
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
