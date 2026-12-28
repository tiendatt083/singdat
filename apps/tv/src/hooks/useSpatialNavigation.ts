import { useEffect } from 'react';
import { useKaraokeStore } from '../store/useKaraokeStore';

type Direction = 'up' | 'down' | 'left' | 'right';

const TIZEN_HARDWARE_KEYS = [
  'MediaPlayPause',
  'MediaPlay',
  'MediaPause',
  'MediaTrackNext',
  'MediaRewind',
  'VolumeUp',
  'VolumeDown',
  'ColorF0Red',
  'ColorF1Green',
  'ColorF2Yellow',
  'ColorF3Blue',
] as const;

function isElementVisibleAndEnabled(el: HTMLElement): boolean {
  if (el.hasAttribute('disabled')) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getFocusableElements(modalOpen: boolean): HTMLElement[] {
  const scope: ParentNode = modalOpen
    ? (document.querySelector('[data-tv-modal="qr"]') ?? document)
    : document;

  const nodes = Array.from(
    scope.querySelectorAll<HTMLElement>('[data-tv-focusable="true"]'),
  );

  return nodes.filter((el) => {
    if (!modalOpen && el.closest('[data-tv-modal="qr"]')) return false;
    return isElementVisibleAndEnabled(el);
  });
}

function setActiveFocusElement(target: HTMLElement | null): void {
  const previous = document.querySelectorAll<HTMLElement>(
    '[data-tv-focusable="true"][data-focused="true"]',
  );
  previous.forEach((el) => {
    if (el !== target) {
      el.removeAttribute('data-focused');
    }
  });

  if (!target) return;
  target.setAttribute('data-focused', 'true');
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
}

function isOutsideScrollViewport(el: HTMLElement, scrollBox: HTMLElement): boolean {
  const elRect = el.getBoundingClientRect();
  const boxRect = scrollBox.getBoundingClientRect();
  return elRect.bottom <= boxRect.top + 4 || elRect.top >= boxRect.bottom - 4;
}

function findNextFocusable(
  current: HTMLElement,
  candidates: HTMLElement[],
  direction: Direction,
): HTMLElement | null {
  const from = current.getBoundingClientRect();
  const fromCx = from.left + from.width / 2;
  const fromCy = from.top + from.height / 2;
  const currentScrollBox = current.closest<HTMLElement>('[data-tv-scroll-container="true"]');

  let best: HTMLElement | null = null;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const candidate of candidates) {
    if (candidate === current) continue;

    // Nếu đi từ bên ngoài vào khung cuộn dọc -> chỉ chọn thẻ đang hiển thị trong vùng nhìn thấy
    const candidateScrollBox = candidate.closest<HTMLElement>('[data-tv-scroll-container="true"]');
    if (
      candidateScrollBox &&
      candidateScrollBox !== currentScrollBox &&
      isOutsideScrollViewport(candidate, candidateScrollBox)
    ) {
      continue;
    }

    const to = candidate.getBoundingClientRect();
    const toCx = to.left + to.width / 2;
    const toCy = to.top + to.height / 2;

    const dx = toCx - fromCx;
    const dy = toCy - fromCy;

    let primary = 0;
    let secondary = 0;

    switch (direction) {
      case 'right':
        if (dx <= 6) continue;
        primary = dx;
        secondary = Math.abs(dy);
        break;
      case 'left':
        if (dx >= -6) continue;
        primary = -dx;
        secondary = Math.abs(dy);
        break;
      case 'down':
        if (dy <= 6) continue;
        primary = dy;
        secondary = Math.abs(dx);
        break;
      case 'up':
        if (dy >= -6) continue;
        primary = -dy;
        secondary = Math.abs(dx);
        break;
    }

    // Ưu tiên phần tử thẳng hàng trong cùng trục di chuyển, tránh nhảy chéo bất ngờ
    const overlapBonus =
      direction === 'up' || direction === 'down'
        ? to.right > from.left && to.left < from.right
          ? 0.55
          : 1
        : to.bottom > from.top && to.top < from.bottom
          ? 0.55
          : 1;

    const score = (primary + secondary * 2.4) * overlapBonus;
    if (score < bestScore) {
      bestScore = score;
      best = candidate;
    }
  }

  return best;
}

/**
 * Hệ thống điều hướng Remote TV Samsung (Spatial Navigation) cho toàn bộ 5 vùng:
 * Top Bar, 5 Tab thể loại, Lưới 6 bài + phân trang, Bàn phím ảo / Danh sách Đã chọn, và 7 nút thanh đáy.
 * Hỗ trợ:
 * - Mũi tên Lên/Xuống/Trái/Phải + Enter (OK) kèm hiệu ứng nhấn 100ms scale(0.96).
 * - Back (Tizen keyCode 10009 / Escape): Đóng Modal QR -> Thu nhỏ Fullscreen -> Đóng danh sách Đã chọn.
 * - Đăng ký phím cứng an toàn qua window.tizen?.tvinputdevice?.registerKey(...).
 */
export function useSpatialNavigation(): void {
  const isQrModalOpen = useKaraokeStore((s) => s.isQrModalOpen);
  const rightPanelMode = useKaraokeStore((s) => s.rightPanelMode);

  // 1. Đăng ký phím cứng Remote Samsung Tizen an toàn (không lỗi trên trình duyệt thường)
  useEffect(() => {
    try {
      const inputDevice = window.tizen?.tvinputdevice;
      if (!inputDevice?.registerKey) return;
      for (const keyName of TIZEN_HARDWARE_KEYS) {
        try {
          inputDevice.registerKey(keyName);
        } catch {
          // Một số đời TV không hỗ trợ đầy đủ mọi phím màu -> bỏ qua an toàn
        }
      }
    } catch {
      // Không phải môi trường Tizen
    }
  }, []);

  // 2. Tự động đặt focus mặc định khi mở app hoặc khi bật/tắt Modal QR
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const candidates = getFocusableElements(isQrModalOpen);
      if (candidates.length === 0) return;

      const currentFocused = document.querySelector<HTMLElement>(
        '[data-tv-focusable="true"][data-focused="true"]',
      );
      if (currentFocused && candidates.includes(currentFocused)) {
        return;
      }

      const preferred =
        candidates.find((el) => el.dataset.tvDefaultFocus === 'true') ??
        candidates[0] ??
        null;
      setActiveFocusElement(preferred);
    }, 60);

    return () => window.clearTimeout(timer);
  }, [isQrModalOpen, rightPanelMode]);

  // 3. Đồng bộ focus khi người dùng di chuột hoặc click trực tiếp
  useEffect(() => {
    const handlePointerDown = (event: MouseEvent) => {
      const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
        '[data-tv-focusable="true"]',
      );
      if (target && isElementVisibleAndEnabled(target)) {
        setActiveFocusElement(target);
      }
    };

    window.addEventListener('mousedown', handlePointerDown);
    return () => window.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // 4. Bộ lắng nghe phím Remote (D-Pad, OK, Back, Media Keys)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const store = useKaraokeStore.getState();
      const { key, keyCode } = event;

      // Phím Back (Samsung Tizen 10009, XF86Back, Escape)
      const isBackKey =
        key === 'Escape' || key === 'XF86Back' || keyCode === 10009;
      if (isBackKey) {
        event.preventDefault();
        if (store.grabbedQueueId) {
          store.setGrabbedQueueId(null);
          return;
        }
        if (store.isQrModalOpen) {
          store.setQrModalOpen(false);
          window.setTimeout(() => {
            const qrBtn = document.querySelector<HTMLElement>(
              '[data-tv-id="topbar-qr"]',
            );
            setActiveFocusElement(qrBtn);
          }, 40);
          return;
        }
        if (store.isFullscreen) {
          store.toggleFullscreen(false);
          return;
        }

        // Đang lướt danh sách bài, gợi ý, bàn phím, hàng chờ hoặc thanh trên cùng:
        // Nhấn nút Trở về (Back) 1 phát -> nhảy thẳng ngay xuống thanh Dock điều khiển đáy!
        const currentFocused = document.querySelector<HTMLElement>(
          '[data-tv-focusable="true"][data-focused="true"]',
        );
        const currentZone = currentFocused
          ?.closest<HTMLElement>('[data-tv-zone]')
          ?.getAttribute('data-tv-zone');

        if (currentZone !== 'bottombar') {
          const dockBtn =
            document.querySelector<HTMLElement>('[data-tv-id="ctrl-toggle-play"]') ??
            document.querySelector<HTMLElement>('[data-tv-zone="bottombar"] [data-tv-focusable="true"]');
          if (dockBtn) {
            setActiveFocusElement(dockBtn);
            return;
          }
        }

        // Nếu đang đứng sẵn ở thanh Dock mà nhấn Trở về thêm lần nữa:
        // đóng Hàng chờ về bàn phím, hoặc xóa từ khóa tìm kiếm về danh sách đề xuất
        if (store.rightPanelMode === 'queue') {
          store.toggleQueuePanel('keyboard');
          return;
        }
        if (store.searchQuery.trim().length > 0) {
          store.setSearchQuery('');
          return;
        }
        return;
      }

      // Khi đang giữ nút 3 gạch (≡) để sắp xếp thứ tự bài trong Hàng chờ:
      // Mũi tên Lên/Xuống di chuyển bài, OK (Enter) để thả!
      if (store.grabbedQueueId && store.rightPanelMode === 'queue' && !store.isQrModalOpen) {
        const grabbedId = store.grabbedQueueId;
        if (key === 'ArrowUp' || key === 'ArrowDown') {
          event.preventDefault();
          const currentIndex = store.queue.findIndex((item) => item.queueId === grabbedId);
          if (currentIndex !== -1) {
            const delta = key === 'ArrowUp' ? -1 : 1;
            const targetIndex = Math.max(0, Math.min(store.queue.length - 1, currentIndex + delta));
            if (targetIndex !== currentIndex) {
              store.moveQueueItem(grabbedId, targetIndex);
              window.requestAnimationFrame(() => {
                const handleEl = document.querySelector<HTMLElement>(
                  `[data-tv-id="queue-drag-${grabbedId}"]`,
                );
                setActiveFocusElement(handleEl);
              });
            }
          }
          return;
        }
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
          event.preventDefault();
          return;
        }
        if (key === 'Enter') {
          event.preventDefault();
          store.setGrabbedQueueId(null);
          window.requestAnimationFrame(() => {
            const handleEl = document.querySelector<HTMLElement>(
              `[data-tv-id="queue-drag-${grabbedId}"]`,
            );
            setActiveFocusElement(handleEl);
          });
          return;
        }
      }

      // Phím media & màu của Remote Samsung Tizen
      if (keyCode === 10252 || key === 'MediaPlayPause') {
        event.preventDefault();
        store.togglePlay();
        return;
      }
      if (keyCode === 415 || key === 'MediaPlay') {
        event.preventDefault();
        store.togglePlay(true);
        return;
      }
      if (keyCode === 19 || key === 'MediaPause') {
        event.preventDefault();
        store.togglePlay(false);
        return;
      }
      if (keyCode === 417 || keyCode === 10233 || key === 'MediaTrackNext') {
        event.preventDefault();
        store.nextSong();
        return;
      }
      if (keyCode === 412 || key === 'MediaRewind') {
        event.preventDefault();
        store.replaySong();
        return;
      }
      if (keyCode === 447 || key === 'AudioVolumeUp') {
        event.preventDefault();
        store.changeVolume(10);
        return;
      }
      if (keyCode === 448 || key === 'AudioVolumeDown') {
        event.preventDefault();
        store.changeVolume(-10);
        return;
      }

      // Khi đang Fullscreen, nhấn Enter/Space cũng có thể tạm dừng/tiếp tục tiện lợi
      if (store.isFullscreen && !store.isQrModalOpen) {
        if (key === 'Enter' || key === ' ') {
          event.preventDefault();
          store.togglePlay();
        }
        return;
      }

      // Phím mũi tên D-Pad
      const directionMap: Record<string, Direction | undefined> = {
        ArrowUp: 'up',
        ArrowDown: 'down',
        ArrowLeft: 'left',
        ArrowRight: 'right',
      };
      const direction = directionMap[key];
      if (direction) {
        event.preventDefault();
        const candidates = getFocusableElements(store.isQrModalOpen);
        if (candidates.length === 0) return;

        const current = document.querySelector<HTMLElement>(
          '[data-tv-focusable="true"][data-focused="true"]',
        );

        if (!current || !candidates.includes(current)) {
          setActiveFocusElement(candidates[0] ?? null);
          return;
        }

        const next = findNextFocusable(current, candidates, direction);
        if (next) {
          setActiveFocusElement(next);
        }
        return;
      }

      // Phím OK / Enter -> bấm nút đang focus kèm hiệu ứng scale(0.96) 100ms
      if (key === 'Enter') {
        const current = document.querySelector<HTMLElement>(
          '[data-tv-focusable="true"][data-focused="true"]',
        );
        if (current && isElementVisibleAndEnabled(current)) {
          event.preventDefault();
          current.setAttribute('data-pressed', 'true');
          current.click();
          window.setTimeout(() => {
            current.removeAttribute('data-pressed');
          }, 110);
        }
        return;
      }

      // Hỗ trợ gõ trực tiếp bằng bàn phím rời / máy tính khi đang ở chế độ bàn phím ảo
      if (
        !store.isQrModalOpen &&
        store.rightPanelMode === 'keyboard' &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey
      ) {
        if (key === 'Backspace') {
          event.preventDefault();
          if (store.searchQuery.length > 0) {
            store.setSearchQuery(store.searchQuery.slice(0, -1));
          }
          return;
        }
        if (key.length === 1 && /^[a-zA-Z0-9 ]$/.test(key)) {
          event.preventDefault();
          store.setSearchQuery(`${store.searchQuery}${key.toLowerCase()}`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
