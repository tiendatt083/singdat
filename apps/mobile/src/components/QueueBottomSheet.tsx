import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { QueueItem } from '@singdat/shared';

interface QueueListContentProps {
  queue: QueueItem[];
  onPlayNow: (queueId: string, title: string) => void;
  onPrioritize: (queueId: string, title: string) => void;
  onMove: (queueId: string, toIndex: number) => void;
  onRemove: (queueId: string, title: string) => void;
}

interface ActiveDragState {
  queueId: string;
  startIndex: number;
  targetIndex: number;
  startY: number;
  offsetY: number;
  itemStride: number;
}

/**
 * Nội dung danh sách Hàng chờ đồng bộ 100% với TV:
 * - Kéo thả 60fps siêu mượt kiểu Spotify/iOS bằng Pointer Events + GPU translate3d:
 *   bài đang kéo bám sát ngón tay/chuột, các bài xung quanh tự né mượt mà,
 *   chỉ gửi 1 lệnh onMove duy nhất khi thả tay nên không bao giờ bị khựng hay giật mạng.
 */
export function QueueListContent({
  queue,
  onPlayNow,
  onPrioritize,
  onMove,
  onRemove,
}: QueueListContentProps) {
  const [localQueue, setLocalQueue] = useState<QueueItem[]>(queue);
  const [drag, setDrag] = useState<ActiveDragState | null>(null);
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const dragRef = useRef<ActiveDragState | null>(null);

  // Đồng bộ từ TV khi không đang kéo
  useEffect(() => {
    if (!dragRef.current) {
      setLocalQueue(queue);
    }
  }, [queue]);

  if (localQueue.length === 0) {
    return (
      <div className="py-10 text-center flex flex-col gap-1.5">
        <p className="text-mobile-title text-ink-primary font-semibold">
          Hàng chờ đang trống
        </p>
        <p className="text-mobile-body text-ink-secondary">
          Chọn bài hát bên cạnh để thêm vào hàng chờ trên TV!
        </p>
      </div>
    );
  }

  const handleGripPointerDown = (
    e: ReactPointerEvent<HTMLButtonElement>,
    item: QueueItem,
    idx: number,
  ) => {
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);

    const rowEl = rowRefs.current.get(item.queueId);
    const rowHeight = rowEl ? rowEl.getBoundingClientRect().height : 56;
    const itemStride = rowHeight + 6; // khớp gap-1.5 (6px)

    const initial: ActiveDragState = {
      queueId: item.queueId,
      startIndex: idx,
      targetIndex: idx,
      startY: e.clientY,
      offsetY: 0,
      itemStride,
    };
    dragRef.current = initial;
    setDrag(initial);
  };

  const handleGripPointerMove = (e: ReactPointerEvent<HTMLButtonElement>) => {
    const current = dragRef.current;
    if (!current) return;
    e.preventDefault();

    const offsetY = e.clientY - current.startY;
    const deltaSlots = Math.round(offsetY / current.itemStride);
    const clampedTarget = Math.max(
      0,
      Math.min(localQueue.length - 1, current.startIndex + deltaSlots),
    );

    const updated: ActiveDragState = {
      ...current,
      offsetY,
      targetIndex: clampedTarget,
    };
    dragRef.current = updated;
    setDrag(updated);
  };

  const finishDrag = () => {
    const current = dragRef.current;
    if (!current) return;

    dragRef.current = null;
    setDrag(null);

    if (current.targetIndex !== current.startIndex) {
      // Cập nhật lạc quan ngay lập tức để không bị giật về vị trí cũ trước khi server trả lời
      setLocalQueue((prev) => {
        const next = [...prev];
        const fromIdx = next.findIndex((q) => q.queueId === current.queueId);
        if (fromIdx === -1) return prev;
        const [moved] = next.splice(fromIdx, 1);
        if (!moved) return prev;
        next.splice(current.targetIndex, 0, moved);
        return next;
      });
      onMove(current.queueId, current.targetIndex);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 relative">
      {localQueue.map((item, idx) => {
        const isDragged = drag?.queueId === item.queueId;

        // Tính dịch chuyển mượt cho các dòng lân cận nhường chỗ cho dòng đang kéo
        let shiftY = 0;
        if (drag && !isDragged) {
          if (
            drag.startIndex < drag.targetIndex &&
            idx > drag.startIndex &&
            idx <= drag.targetIndex
          ) {
            shiftY = -drag.itemStride;
          } else if (
            drag.startIndex > drag.targetIndex &&
            idx >= drag.targetIndex &&
            idx < drag.startIndex
          ) {
            shiftY = drag.itemStride;
          }
        }

        const rowStyle = isDragged
          ? {
              transform: `translate3d(0, ${drag.offsetY}px, 0) scale(1.02)`,
              zIndex: 25,
              transition: 'box-shadow 160ms ease',
            }
          : drag
            ? {
                transform: `translate3d(0, ${shiftY}px, 0)`,
                transition: 'transform 180ms cubic-bezier(0.22, 1, 0.36, 1)',
              }
            : undefined;

        return (
          <div
            key={item.queueId}
            ref={(el) => {
              if (el) rowRefs.current.set(item.queueId, el);
              else rowRefs.current.delete(item.queueId);
            }}
            data-testid={`mob-queue-item-${idx}`}
            style={rowStyle}
            className={`rounded-xl px-1.5 py-2 flex items-center gap-2 will-change-transform ${
              isDragged
                ? 'bg-[#173D52] border-2 border-accent-primary shadow-[0_14px_30px_rgba(0,0,0,0.45)]'
                : 'sd-surface'
            }`}
          >
            {/* Nút 3 gạch ngang (≡) kéo thả mượt 60fps bằng chuột hoặc ngón tay */}
            <button
              type="button"
              aria-label={`Kéo để đổi thứ tự bài ${item.song.title}`}
              title="Giữ và kéo lên/xuống để đổi thứ tự"
              onPointerDown={(e) => handleGripPointerDown(e, item, idx)}
              onPointerMove={handleGripPointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              className={`rounded-lg w-8 h-8 flex items-center justify-center shrink-0 touch-none select-none cursor-grab active:cursor-grabbing ${
                isDragged
                  ? 'bg-accent-primary text-[#0D2534]'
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

            {/* Tên bài hát */}
            <p className="min-w-0 flex-1 text-mobile-body font-semibold text-ink-primary line-clamp-2">
              {item.song.title}
            </p>

          {/* 3 nút thao tác gọn bằng icon: Sao Ưu tiên | Phát ngay | Thùng rác */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid={`mob-queue-prio-${idx}`}
              disabled={idx === 0}
              aria-label={`Ưu tiên bài ${item.song.title}`}
              title="Ưu tiên lên đầu"
              onClick={() => onPrioritize(item.queueId, item.song.title)}
              className="sd-focusable rounded-lg w-8 h-8 bg-accent-primary/15 border border-accent-primary/50 flex items-center justify-center text-accent-primary shrink-0 disabled:opacity-30 disabled:pointer-events-none"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M12 2.6l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.5l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.6z" />
              </svg>
            </button>
            <button
              type="button"
              data-testid={`mob-queue-playnow-${idx}`}
              aria-label={`Phát ngay ${item.song.title}`}
              onClick={() => onPlayNow(item.queueId, item.song.title)}
              className="sd-focusable rounded-lg w-8 h-8 bg-white/12 border border-white/25 flex items-center justify-center text-white shrink-0"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M7 5.2a1 1 0 0 1 1.52-.85l10.5 6.8a1 1 0 0 1 0 1.7l-10.5 6.8A1 1 0 0 1 7 18.8V5.2z" />
              </svg>
            </button>
            <button
              type="button"
              data-testid={`mob-queue-del-${idx}`}
              aria-label={`Xóa ${item.song.title}`}
              onClick={() => onRemove(item.queueId, item.song.title)}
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
  );
}

interface QueueBottomSheetProps extends QueueListContentProps {
  isOpen: boolean;
  onClose: () => void;
}

/**
 * Trang "Hàng chờ" mở full màn hình (vẫn giữ Header trên cùng và thanh Dock thủy tinh lỏng ở đáy).
 * Bấm lại nút "Đã chọn" trên thanh Dock để quay về danh sách chọn bài — không cần nút Đóng thừa.
 */
export function QueueBottomSheet({
  isOpen,
  queue,
  onPlayNow,
  onPrioritize,
  onMove,
  onRemove,
}: QueueBottomSheetProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="queue-bottom-sheet"
      role="region"
      aria-label="Hàng chờ trên TV"
      className="sd-panel-enter fixed inset-0 z-20 pt-[62px] bg-singdat-base flex flex-col"
    >
      {/* Tiêu đề Hàng chờ (không có nút Đóng thừa) */}
      <div className="px-4 md:px-6 pt-3.5 pb-3 border-b border-surface flex items-center gap-2.5 shrink-0">
        <h2 className="text-mobile-heading text-ink-primary font-bold">
          Hàng chờ
        </h2>
        <span className="px-2.5 py-0.5 rounded-full bg-accent-secondary text-white text-mobile-caption font-bold tabular-nums">
          {queue.length}
        </span>
      </div>

      {/* Nội dung Hàng chờ phủ kín toàn màn hình, chừa pb-24 cho thanh Dock nổi ở đáy */}
      <div className="flex-1 overflow-y-auto no-scrollbar px-3.5 md:px-6 pt-3 pb-28">
        <QueueListContent
          queue={queue}
          onPlayNow={onPlayNow}
          onPrioritize={onPrioritize}
          onMove={onMove}
          onRemove={onRemove}
        />
      </div>
    </div>
  );
}
