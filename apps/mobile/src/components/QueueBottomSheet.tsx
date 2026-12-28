import { useRef, useState } from 'react';
import type { QueueItem } from '@singdat/shared';

interface QueueListContentProps {
  queue: QueueItem[];
  onPlayNow: (queueId: string, title: string) => void;
  onPrioritize: (queueId: string, title: string) => void;
  onMove: (queueId: string, toIndex: number) => void;
  onRemove: (queueId: string, title: string) => void;
}

/**
 * Nội dung danh sách Hàng chờ đồng bộ 100% với TV:
 * - Icon 3 gạch ngang (≡) kéo thả mượt bằng chuột (Laptop) hoặc ngón tay (Điện thoại/iPad).
 * - 3 nút thao tác: Ưu tiên | Icon Phát | Icon thùng rác.
 */
export function QueueListContent({
  queue,
  onPlayNow,
  onPrioritize,
  onMove,
  onRemove,
}: QueueListContentProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);

  if (queue.length === 0) {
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

  const handleTouchMoveReorder = (clientX: number, clientY: number) => {
    const activeId = draggingIdRef.current;
    if (!activeId) return;
    const targetEl = document
      .elementFromPoint(clientX, clientY)
      ?.closest<HTMLElement>('[data-queue-index]');
    if (!targetEl) return;
    const targetIdx = Number.parseInt(targetEl.dataset.queueIndex ?? '', 10);
    if (Number.isNaN(targetIdx)) return;
    const currentIdx = queue.findIndex((q) => q.queueId === activeId);
    if (currentIdx !== -1 && currentIdx !== targetIdx) {
      onMove(activeId, targetIdx);
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      {queue.map((item, idx) => {
        const isDragging = draggingId === item.queueId;
        return (
          <div
            key={item.queueId}
            data-testid={`mob-queue-item-${idx}`}
            data-queue-index={idx}
            draggable
            onDragStart={() => {
              draggingIdRef.current = item.queueId;
              setDraggingId(item.queueId);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              if (draggingIdRef.current && draggingIdRef.current !== item.queueId) {
                onMove(draggingIdRef.current, idx);
              }
            }}
            onDragEnd={() => {
              draggingIdRef.current = null;
              setDraggingId(null);
            }}
            className={`rounded-xl px-2.5 py-2 flex items-center gap-2 transition-transform duration-focus ease-focus ${
              isDragging
                ? 'bg-accent-primary/15 border-2 border-accent-primary shadow-focus-cyan scale-[1.01]'
                : 'sd-surface'
            }`}
          >
            {/* Nút 3 gạch ngang (≡) giống hệt bản TV — kéo thả bằng chuột hoặc chạm giữ kéo trên điện thoại */}
            <button
              type="button"
              aria-label={`Kéo để đổi thứ tự bài ${item.song.title}`}
              title="Kéo lên/xuống để đổi thứ tự"
              onTouchStart={() => {
                draggingIdRef.current = item.queueId;
                setDraggingId(item.queueId);
              }}
              onTouchMove={(e) => {
                const touch = e.touches[0];
                if (touch) {
                  handleTouchMoveReorder(touch.clientX, touch.clientY);
                }
              }}
              onTouchEnd={() => {
                draggingIdRef.current = null;
                setDraggingId(null);
              }}
              className={`sd-focusable rounded-lg w-8 h-8 flex items-center justify-center shrink-0 touch-none cursor-grab active:cursor-grabbing ${
                isDragging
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

          {/* 3 nút thao tác đồng bộ 100% với TV: Ưu tiên | Icon Phát | Icon thùng rác */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid={`mob-queue-prio-${idx}`}
              disabled={idx === 0}
              onClick={() => onPrioritize(item.queueId, item.song.title)}
              className="sd-focusable rounded-lg px-2.5 h-9 bg-accent-primary/15 border border-accent-primary/50 text-accent-primary text-[12px] font-semibold whitespace-nowrap disabled:opacity-30 disabled:pointer-events-none"
            >
              Ưu tiên
            </button>
            <button
              type="button"
              data-testid={`mob-queue-playnow-${idx}`}
              aria-label={`Phát ngay ${item.song.title}`}
              onClick={() => onPlayNow(item.queueId, item.song.title)}
              className="sd-focusable rounded-lg w-9 h-9 bg-white/12 border border-white/25 flex items-center justify-center text-white shrink-0"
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
              className="sd-focusable rounded-lg w-9 h-9 bg-white/8 border border-white/15 flex items-center justify-center text-ink-secondary hover:text-accent-secondary shrink-0"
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
 * Bottom Sheet "Hàng chờ" trượt lên mượt 220ms trên Điện thoại & iPad.
 */
export function QueueBottomSheet({
  isOpen,
  queue,
  onClose,
  onPlayNow,
  onPrioritize,
  onMove,
  onRemove,
}: QueueBottomSheetProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="queue-bottom-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Hàng chờ trên TV"
      className="fixed inset-0 z-50 bg-[#122B38]/80 flex flex-col justify-end"
      onClick={onClose}
    >
      <div
        className="sd-panel-enter w-full max-w-2xl mx-auto max-h-[80vh] rounded-t-3xl bg-surface-elevated border-t-2 border-accent-secondary/70 flex flex-col pb-[env(safe-area-inset-bottom)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Thanh kéo & Tiêu đề */}
        <div className="px-4 pt-3 pb-3 border-b border-surface flex flex-col gap-2.5 shrink-0">
          <div className="w-10 h-1 rounded-full bg-white/25 mx-auto" />
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-mobile-heading text-ink-primary font-bold">
                Hàng chờ
              </h2>
              <span className="px-2.5 py-0.5 rounded-full bg-accent-secondary text-ink-primary text-mobile-caption font-bold tabular-nums">
                {queue.length}
              </span>
            </div>

            <button
              type="button"
              data-testid="btn-close-queue-sheet"
              onClick={onClose}
              className="sd-focusable sd-surface rounded-xl px-3.5 h-9 text-mobile-caption font-semibold text-accent-primary"
            >
              Đóng
            </button>
          </div>
        </div>

        {/* Nội dung Hàng chờ */}
        <div className="flex-1 overflow-y-auto no-scrollbar p-3.5">
          <QueueListContent
            queue={queue}
            onPlayNow={onPlayNow}
            onPrioritize={onPrioritize}
            onMove={onMove}
            onRemove={onRemove}
          />
        </div>
      </div>
    </div>
  );
}
