import type { QueueItem } from '@singdat/shared';

interface QueueListContentProps {
  queue: QueueItem[];
  onPlayNow: (queueId: string, title: string) => void;
  onPrioritize: (queueId: string, title: string) => void;
  onMove: (queueId: string, toIndex: number) => void;
  onRemove: (queueId: string, title: string) => void;
}

/**
 * Nội dung danh sách Hàng chờ tái sử dụng cho cả:
 * - Cột phải cố định trên Laptop/Desktop (`lg:`)
 * - Bottom Sheet trên Điện thoại / iPad (`< lg`)
 */
export function QueueListContent({
  queue,
  onPlayNow,
  onPrioritize,
  onMove,
  onRemove,
}: QueueListContentProps) {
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

  return (
    <div className="flex flex-col gap-2">
      {queue.map((item, idx) => (
        <div
          key={item.queueId}
          data-testid={`mob-queue-item-${idx}`}
          className="sd-surface rounded-xl px-2.5 py-2 flex items-center gap-2"
        >
          {/* Nút đổi thứ tự lên / xuống */}
          <div className="flex flex-col gap-0.5 shrink-0">
            <button
              type="button"
              disabled={idx === 0}
              aria-label="Chuyển lên trên"
              onClick={() => onMove(item.queueId, idx - 1)}
              className="sd-focusable sd-surface w-7 h-5 rounded flex items-center justify-center text-accent-primary disabled:opacity-30 disabled:pointer-events-none"
            >
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
                <polyline points="18 15 12 9 6 15" />
              </svg>
            </button>
            <button
              type="button"
              disabled={idx === queue.length - 1}
              aria-label="Chuyển xuống dưới"
              onClick={() => onMove(item.queueId, idx + 1)}
              className="sd-focusable sd-surface w-7 h-5 rounded flex items-center justify-center text-accent-primary disabled:opacity-30 disabled:pointer-events-none"
            >
              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6">
                <polyline points="6 9 12 15 18 9" />
              </svg>
            </button>
          </div>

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
      ))}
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
        <div className="flex-1 overflow-y-auto p-3.5">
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
