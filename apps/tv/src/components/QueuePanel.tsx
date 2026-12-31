import {
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useKaraokeStore } from '../store/useKaraokeStore';

interface ActiveTvDragState {
  queueId: string;
  startIndex: number;
  targetIndex: number;
  startY: number;
  offsetYCss: number;
  scale: number;
  itemStrideCss: number;
  hasDragged: boolean;
}

/**
 * Bảng "Hàng chờ" hiển thị thay thế vị trí bàn phím ảo (chuyển mượt 220ms).
 * Hỗ trợ đầy đủ cả 2 cách đổi thứ tự bài hát:
 * 1. Điều khiển Remote TV: nhấn OK vào nút 3 gạch (≡) để giữ -> nhấn Lên/Xuống đổi vị trí -> nhấn OK hoặc Trở về để thả.
 * 2. Chuột / Magic Remote: giữ và kéo nút 3 gạch (≡) lên/xuống mượt 60fps (Pointer Events chuẩn tỉ lệ TvViewportScaler),
 *    hoặc bấm chọn bài cần dời rồi bấm vào dòng đích để chuyển ngay tới vị trí đó.
 */
export function QueuePanel() {
  const queue = useKaraokeStore((s) => s.queue);
  const grabbedQueueId = useKaraokeStore((s) => s.grabbedQueueId);
  const prioritizeSong = useKaraokeStore((s) => s.prioritizeSong);
  const playQueueItemNow = useKaraokeStore((s) => s.playQueueItemNow);
  const moveQueueItem = useKaraokeStore((s) => s.moveQueueItem);
  const removeFromQueue = useKaraokeStore((s) => s.removeFromQueue);
  const setGrabbedQueueId = useKaraokeStore((s) => s.setGrabbedQueueId);

  const [drag, setDrag] = useState<ActiveTvDragState | null>(null);
  const dragRef = useRef<ActiveTvDragState | null>(null);
  const suppressNextClickRef = useRef(false);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const handleToggleGrab = (queueId: string, idx: number) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }

    // Nếu đang giữ 1 bài khác rồi bấm vào dòng này -> dời thẳng bài đang giữ tới vị trí này và thả
    if (grabbedQueueId && grabbedQueueId !== queueId) {
      moveQueueItem(grabbedQueueId, idx);
      setGrabbedQueueId(null);
      return;
    }

    setGrabbedQueueId(grabbedQueueId === queueId ? null : queueId);
  };

  const handleGripPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    queueId: string,
    idx: number,
  ) => {
    // Chỉ xử lý nút chuột trái / chạm cảm ứng
    if (e.button !== 0) return;

    const rowEl = rowRefs.current.get(queueId);
    const rectHeight = rowEl ? rowEl.getBoundingClientRect().height : 46;
    const offsetHeight = rowEl && rowEl.offsetHeight > 0 ? rowEl.offsetHeight : 46;
    const scale = offsetHeight > 0 ? rectHeight / offsetHeight : 1;
    const itemStrideCss = offsetHeight + 6; // khớp space-y-1.5 (6px)

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Bỏ qua trên môi trường không hỗ trợ pointer capture
    }

    const initial: ActiveTvDragState = {
      queueId,
      startIndex: idx,
      targetIndex: idx,
      startY: e.clientY,
      offsetYCss: 0,
      scale: scale > 0 ? scale : 1,
      itemStrideCss,
      hasDragged: false,
    };
    dragRef.current = initial;
  };

  const handleGripPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    if (!current) return;

    const rawDy = e.clientY - current.startY;
    if (!current.hasDragged && Math.abs(rawDy) < 8) {
      return;
    }

    e.preventDefault();
    const offsetYCss = rawDy / current.scale;
    const deltaSlots = Math.round(offsetYCss / current.itemStrideCss);
    const clampedTarget = Math.max(
      0,
      Math.min(queue.length - 1, current.startIndex + deltaSlots),
    );

    const updated: ActiveTvDragState = {
      ...current,
      offsetYCss,
      targetIndex: clampedTarget,
      hasDragged: true,
    };
    dragRef.current = updated;
    setDrag(updated);
  };

  const finishGripDrag = () => {
    const current = dragRef.current;
    if (!current) return;

    dragRef.current = null;
    setDrag(null);

    if (current.hasDragged) {
      // Ngăn sự kiện click phát sinh ngay sau khi thả kéo làm bật nhầm chế độ giữ Remote
      suppressNextClickRef.current = true;
      window.setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 120);

      if (current.targetIndex !== current.startIndex) {
        moveQueueItem(current.queueId, current.targetIndex);
      }
      if (grabbedQueueId === current.queueId) {
        setGrabbedQueueId(null);
      }
    }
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
          className="flex-1 min-h-0 overflow-y-auto sd-tv-scroll flex flex-col space-y-1.5 px-1 py-0.5 relative"
        >
          {queue.map((item, idx) => {
            const isGrabbed = grabbedQueueId === item.queueId;
            const isDragged = drag?.queueId === item.queueId;

            let shiftY = 0;
            if (drag && !isDragged) {
              if (
                drag.startIndex < drag.targetIndex &&
                idx > drag.startIndex &&
                idx <= drag.targetIndex
              ) {
                shiftY = -drag.itemStrideCss;
              } else if (
                drag.startIndex > drag.targetIndex &&
                idx >= drag.targetIndex &&
                idx < drag.startIndex
              ) {
                shiftY = drag.itemStrideCss;
              }
            }

            const rowStyle =
              isDragged && drag
                ? {
                    transform: `translate3d(0, ${drag.offsetYCss}px, 0) scale(1.02)`,
                    zIndex: 25,
                  }
              : drag
                ? {
                    transform: `translate3d(0, ${shiftY}px, 0)`,
                    transition: 'transform 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }
                : undefined;

            return (
              <div
                key={item.queueId}
                ref={(el) => {
                  if (el) rowRefs.current.set(item.queueId, el);
                  else rowRefs.current.delete(item.queueId);
                }}
                data-testid={`queue-row-${idx}`}
                style={rowStyle}
                className={`rounded-xl px-1.5 py-1.5 flex items-center space-x-2 shrink-0 ${
                  isGrabbed || isDragged
                    ? 'bg-[#173D52] border-2 border-accent-primary shadow-focus-cyan'
                    : 'sd-surface'
                }`}
              >
                {/* Nút 3 gạch ngang (≡) / mũi tên lên xuống (↕ khi đang giữ): hỗ trợ cả Remote TV & kéo thả chuột */}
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
                      : 'Nhấn OK hoặc kéo lên/xuống để đổi thứ tự bài'
                  }
                  onPointerDown={(e) => handleGripPointerDown(e, item.queueId, idx)}
                  onPointerMove={handleGripPointerMove}
                  onPointerUp={finishGripDrag}
                  onPointerCancel={finishGripDrag}
                  onClick={() => handleToggleGrab(item.queueId, idx)}
                  className={`sd-focusable w-8 h-8 rounded-lg flex items-center justify-center shrink-0 touch-none select-none cursor-grab active:cursor-grabbing ${
                    isGrabbed || isDragged
                      ? 'bg-accent-primary text-[#122B38]'
                      : 'sd-surface text-ink-secondary'
                  }`}
                >
                  {isGrabbed || isDragged ? (
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="8 8 12 4 16 8" />
                      <polyline points="8 16 12 20 16 16" />
                      <line x1="12" y1="4" x2="12" y2="20" />
                    </svg>
                  ) : (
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
                  )}
                </button>

                {/* Tên bài hát cỡ chữ to rõ */}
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
                    style={{
                      backgroundColor: 'rgba(251, 191, 36, 0.24)',
                      borderColor: 'rgba(252, 211, 77, 0.85)',
                      borderWidth: '1.5px',
                      color: '#FDE047',
                    }}
                    className="sd-focusable rounded-lg w-8 h-8 border flex items-center justify-center shrink-0 disabled:opacity-30 disabled:pointer-events-none"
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
                    style={{
                      backgroundColor: 'rgba(61, 245, 223, 0.26)',
                      borderColor: 'rgba(61, 245, 223, 0.9)',
                      borderWidth: '1.5px',
                      color: '#5FFBF1',
                    }}
                    className="sd-focusable rounded-lg w-8 h-8 border flex items-center justify-center shrink-0"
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
                    style={{
                      backgroundColor: 'rgba(255, 92, 122, 0.24)',
                      borderColor: 'rgba(255, 117, 143, 0.88)',
                      borderWidth: '1.5px',
                      color: '#FF758F',
                    }}
                    className="sd-focusable rounded-lg w-8 h-8 border flex items-center justify-center shrink-0"
                  >
                    <svg
                      className="w-4 h-4"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.3"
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
