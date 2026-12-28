import { useEffect } from 'react';
import { useKaraokeStore } from '../store/useKaraokeStore';

type Direction = 'up' | 'down' | 'left' | 'right';

const TIZEN_HARDWARE_KEYS = [
  'MediaPlayPause',
  'MediaPlay',
  'MediaPause',
  'MediaTrackNext',
  'MediaRewind',
  'ColorF0Red',
  'ColorF1Green',
  'ColorF2Yellow',
  'ColorF3Blue',
] as const;

// Lưu vị trí X tương đối (0..1) trên bàn phím khi đi qua phím Space để nhấn Lên quay lại đúng cột cũ
let rememberedKbdXRatio: number | null = null;

function itemAt(list: readonly HTMLElement[] | undefined, idx: number): HTMLElement | null {
  if (!list || idx < 0 || idx >= list.length) return null;
  return list[idx] ?? null;
}

function lastItem(list: readonly HTMLElement[] | undefined): HTMLElement | null {
  if (!list || list.length === 0) return null;
  return list[list.length - 1] ?? null;
}

function isElementVisibleAndEnabled(el: HTMLElement | null | undefined): el is HTMLElement {
  if (!el || !el.isConnected) return false;
  if (el.hasAttribute('disabled')) return false;
  if (el.getAttribute('aria-disabled') === 'true') return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function getZone(el: HTMLElement): string {
  return (
    el.closest<HTMLElement>('[data-tv-zone]')?.getAttribute('data-tv-zone') ??
    ''
  );
}

function getZoneFocusables(zone: string): HTMLElement[] {
  const container = document.querySelector<HTMLElement>(
    `[data-tv-zone="${zone}"]`,
  );
  if (!container) return [];
  const nodes = container.matches('[data-tv-focusable="true"]')
    ? [container]
    : Array.from(
        container.querySelectorAll<HTMLElement>('[data-tv-focusable="true"]'),
      );
  return nodes.filter(isElementVisibleAndEnabled);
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

/**
 * Cuộn tức thời bên trong duy nhất khung cuộn chứa phần tử đang focus:
 * - Tương thích 100% với TvViewportScaler (transform: scale).
 * - Không dùng scrollIntoView({ behavior: 'smooth' }) vì gây sai tọa độ khi bấm nhanh trên TV Samsung.
 * - Với lưới bài hát (song-grid), chừa khoảng trống 112px phía dưới để thẻ focus không bao giờ bị thanh Dock nổi che.
 */
function scrollElementIntoContainer(target: HTMLElement): void {
  const scrollBox = target.closest<HTMLElement>(
    '[data-tv-scroll-container="true"]',
  );
  if (!scrollBox) return;

  const boxRect = scrollBox.getBoundingClientRect();
  const elRect = target.getBoundingClientRect();
  if (boxRect.height <= 0 || scrollBox.clientHeight <= 0) return;

  const scale = boxRect.height / scrollBox.clientHeight;
  const relTop = (elRect.top - boxRect.top) / scale;
  const relBottom = (elRect.bottom - boxRect.top) / scale;

  const isSongGrid = scrollBox.getAttribute('data-tv-zone') === 'grid';
  const topPad = 14;
  const bottomPad = isSongGrid ? 112 : 16;
  const visibleBottom = scrollBox.clientHeight - bottomPad;

  if (relTop < topPad) {
    scrollBox.scrollTop = Math.max(0, scrollBox.scrollTop + (relTop - topPad));
  } else if (relBottom > visibleBottom) {
    scrollBox.scrollTop = scrollBox.scrollTop + (relBottom - visibleBottom);
  }
}

export function setActiveFocusElement(target: HTMLElement | null): void {
  const previous = document.querySelectorAll<HTMLElement>(
    '[data-tv-focusable="true"][data-focused="true"]',
  );
  previous.forEach((el) => {
    if (el !== target) {
      el.removeAttribute('data-focused');
    }
  });

  if (!target || !isElementVisibleAndEnabled(target)) return;
  target.setAttribute('data-focused', 'true');
  target.focus({ preventScroll: true });
  scrollElementIntoContainer(target);
}

function getVisibleItemsInScrollBox(items: HTMLElement[]): HTMLElement[] {
  const first = itemAt(items, 0);
  if (!first) return [];
  const scrollBox = first.closest<HTMLElement>(
    '[data-tv-scroll-container="true"]',
  );
  if (!scrollBox) return items;

  const boxRect = scrollBox.getBoundingClientRect();
  const isSongGrid = scrollBox.getAttribute('data-tv-zone') === 'grid';
  const scale =
    boxRect.height > 0 && scrollBox.clientHeight > 0
      ? boxRect.height / scrollBox.clientHeight
      : 1;
  // Loại trừ các thẻ bị thanh Dock nổi che kín ở mép đáy
  const effectiveBottom = boxRect.bottom - (isSongGrid ? 92 * scale : 4);

  const visible = items.filter((el) => {
    const r = el.getBoundingClientRect();
    const cy = r.top + r.height / 2;
    return cy >= boxRect.top + 4 && cy <= effectiveBottom;
  });

  return visible.length > 0 ? visible : items;
}

function getActiveTabOrFallback(preferredIndex?: number): HTMLElement | null {
  const tabs = getZoneFocusables('tabs');
  if (tabs.length === 0) return null;
  if (typeof preferredIndex === 'number') {
    const picked = itemAt(tabs, preferredIndex);
    if (picked) return picked;
  }
  return (
    tabs.find((t) => t.getAttribute('aria-selected') === 'true') ??
    itemAt(tabs, 0)
  );
}

function getTopBarQr(): HTMLElement | null {
  const el = document.querySelector<HTMLElement>('[data-tv-id="topbar-qr"]');
  return isElementVisibleAndEnabled(el) ? el : null;
}

function getDockButton(preferredId?: string): HTMLElement | null {
  if (preferredId) {
    const exact = document.querySelector<HTMLElement>(
      `[data-tv-id="${preferredId}"]`,
    );
    if (isElementVisibleAndEnabled(exact)) return exact;
  }
  return itemAt(getZoneFocusables('bottombar'), 0);
}

function getLeftPanelEntry(
  mode: 'top' | 'bottom' | 'right-edge',
  preferredCol = 0,
): HTMLElement | null {
  // 1. Chế độ danh sách gợi ý tìm kiếm
  const suggestions = getZoneFocusables('suggestions');
  if (suggestions.length > 0) {
    const visible = getVisibleItemsInScrollBox(suggestions);
    if (mode === 'top') return itemAt(suggestions, 0);
    if (mode === 'bottom') return lastItem(visible) ?? itemAt(suggestions, 0);
    return itemAt(visible, Math.floor(visible.length / 2)) ?? itemAt(visible, 0);
  }

  // 2. Chế độ lưới video 3 cột
  const gridCards = getZoneFocusables('grid');
  if (gridCards.length > 0) {
    if (mode === 'top') {
      const idx = Math.min(Math.max(0, preferredCol), Math.min(2, gridCards.length - 1));
      return itemAt(gridCards, idx) ?? itemAt(gridCards, 0);
    }

    const visible = getVisibleItemsInScrollBox(gridCards);
    if (mode === 'bottom') {
      const searchMore = itemAt(getZoneFocusables('search-more'), 0);
      if (searchMore) return searchMore;

      const lastVis = lastItem(visible);
      const lastVisibleIdx = Number(
        lastVis?.getAttribute('data-tv-grid-idx') ?? '0',
      );
      const bottomRow = Math.floor(lastVisibleIdx / 3);
      const targetIdx = Math.min(bottomRow * 3 + preferredCol, gridCards.length - 1);
      return itemAt(gridCards, targetIdx) ?? lastVis;
    }

    // mode === 'right-edge': ưu tiên thẻ cột 2 (phải cùng) đang hiển thị ở giữa vùng nhìn thấy
    const col2Visible = visible.filter(
      (el) => Number(el.getAttribute('data-tv-grid-idx') ?? '0') % 3 === 2,
    );
    if (col2Visible.length > 0) {
      return (
        itemAt(col2Visible, Math.floor(col2Visible.length / 2)) ??
        itemAt(col2Visible, 0)
      );
    }
    return lastItem(visible) ?? itemAt(gridCards, 0);
  }

  return getActiveTabOrFallback();
}

function getKeyboardRows(): HTMLElement[][] {
  const keys = getZoneFocusables('keyboard');
  const rows: HTMLElement[][] = [[], [], [], [], []];
  for (const key of keys) {
    const r = Number(key.getAttribute('data-tv-kbd-row') ?? '-1');
    const bucket = rows[r];
    if (bucket) {
      bucket.push(key);
    }
  }
  for (const row of rows) {
    row.sort(
      (a, b) =>
        Number(a.getAttribute('data-tv-kbd-col') ?? '0') -
        Number(b.getAttribute('data-tv-kbd-col') ?? '0'),
    );
  }
  return rows;
}

function getKeyboardXRatio(el: HTMLElement): number {
  const container = document.querySelector<HTMLElement>('[data-tv-zone="keyboard"]');
  if (!container) return 0.5;
  const cRect = container.getBoundingClientRect();
  const kRect = el.getBoundingClientRect();
  if (cRect.width <= 0) return 0.5;
  return Math.max(0, Math.min(1, (kRect.left + kRect.width / 2 - cRect.left) / cRect.width));
}

function pickKeyByXRatio(
  row: readonly HTMLElement[] | undefined,
  targetRatio: number,
): HTMLElement | null {
  if (!row || row.length === 0) return null;
  let best: HTMLElement | null = itemAt(row, 0);
  let bestDist = Number.POSITIVE_INFINITY;
  for (const key of row) {
    const ratio = getKeyboardXRatio(key);
    const dist = Math.abs(ratio - targetRatio);
    if (dist < bestDist) {
      bestDist = dist;
      best = key;
    }
  }
  return best;
}

function getQueueRows(): HTMLElement[][] {
  const btns = getZoneFocusables('queue');
  const map = new Map<number, HTMLElement[]>();
  for (const btn of btns) {
    const r = Number(btn.getAttribute('data-tv-queue-row') ?? '-1');
    if (r < 0) continue;
    const list = map.get(r) ?? [];
    list.push(btn);
    map.set(r, list);
  }
  return Array.from(map.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) =>
      list.sort(
        (a, b) =>
          Number(a.getAttribute('data-tv-queue-col') ?? '0') -
          Number(b.getAttribute('data-tv-queue-col') ?? '0'),
      ),
    );
}

function getRightPanelEntry(
  fromSide: 'top' | 'left' | 'bottom-left' | 'bottom-right',
): HTMLElement | null {
  const kbdRows = getKeyboardRows();
  const hasKbd = kbdRows.some((r) => r.length > 0);
  if (hasKbd) {
    if (fromSide === 'top') {
      const topRow = kbdRows[0];
      return lastItem(topRow) ?? itemAt(topRow, 0);
    }
    if (fromSide === 'left') {
      return itemAt(kbdRows[1], 0) ?? itemAt(kbdRows[0], 0);
    }
    // Từ thanh đáy (Thu phóng / Đã chọn) nhấn Lên -> luôn vào phím Space (an toàn, không rơi vào nút Xóa hết)
    const bottomRow = kbdRows[4];
    const spaceKey = bottomRow?.find((el) => el.getAttribute('data-tv-id') === 'kbd-space');
    return spaceKey ?? itemAt(bottomRow, 0);
  }

  const queueRows = getQueueRows();
  if (queueRows.length > 0) {
    const allQueueBtns = getZoneFocusables('queue');
    const visibleBtns = getVisibleItemsInScrollBox(allQueueBtns);

    if (fromSide === 'top') {
      // Từ nút QR trên cùng nhấn Xuống -> vào nút Phát ngay (▶) của dòng đầu, tuyệt đối không rơi vào nút Xóa (🗑)
      const firstRow = queueRows[0];
      const playNowBtn = firstRow?.find(
        (b) => b.getAttribute('data-tv-queue-col') === '2',
      );
      return playNowBtn ?? itemAt(firstRow, 0);
    }
    if (fromSide === 'left') {
      const visRowNum = Number(
        itemAt(visibleBtns, 0)?.getAttribute('data-tv-queue-row') ?? '0',
      );
      const targetRow =
        queueRows.find(
          (row) => Number(itemAt(row, 0)?.getAttribute('data-tv-queue-row') ?? '-1') === visRowNum,
        ) ?? queueRows[0];
      return itemAt(targetRow, 0);
    }

    // Từ thanh đáy (Thu phóng / Đã chọn) nhấn Lên -> luôn vào đúng nút 3 gạch (≡, cột 0) của dòng cuối đang nhìn thấy
    // (thẳng trục phía trên nút "Đã chọn" và không bao giờ rơi vào nút thùng rác 🗑)
    const lastVisRowNum = Number(
      lastItem(visibleBtns)?.getAttribute('data-tv-queue-row') ?? '-1',
    );
    const targetBottomRow =
      queueRows.find(
        (row) => Number(itemAt(row, 0)?.getAttribute('data-tv-queue-row') ?? '-1') === lastVisRowNum,
      ) ?? queueRows[queueRows.length - 1];
    return itemAt(targetBottomRow, 0);
  }

  // Hàng chờ đang trống -> nối mượt sang QR hoặc thanh đáy
  if (fromSide === 'top') return getDockButton('ctrl-queue');
  return getTopBarQr();
}

/**
 * Bộ định tuyến D-Pad chuẩn Smart TV theo từng vùng (Zone-Aware + Grid/Matrix Exact):
 * - Tuyệt đối không bỏ qua nút nào, không nhảy chéo lung tung.
 * - Tách biệt rõ các vùng: topbar, tabs, results-bar, suggestions, grid, keyboard/queue, bottombar.
 */
function findNextDeterministic(
  current: HTMLElement,
  direction: Direction,
): HTMLElement | null {
  const zone = getZone(current);

  // 1. TOP BAR (Nút QR Phòng)
  if (zone === 'topbar') {
    if (direction === 'left') {
      return lastItem(getZoneFocusables('tabs')) ?? getLeftPanelEntry('top', 2);
    }
    if (direction === 'down') {
      return getRightPanelEntry('top');
    }
    return null;
  }

  // 2. 5 TAB THỂ LOẠI (Karaoke | All | REMIX | Vinahouse | DJ)
  if (zone === 'tabs') {
    const tabs = getZoneFocusables('tabs');
    const idx = tabs.indexOf(current);
    if (direction === 'left') {
      return itemAt(tabs, idx - 1);
    }
    if (direction === 'right') {
      return idx >= 0 && idx < tabs.length - 1
        ? itemAt(tabs, idx + 1)
        : getTopBarQr();
    }
    if (direction === 'up') {
      return getTopBarQr();
    }
    if (direction === 'down') {
      const resultsBarFirst = itemAt(getZoneFocusables('results-bar'), 0);
      // Nút Xóa nằm bên phải -> chỉ đi vào khi bấm Xuống từ tab cuối (DJ), còn các tab trái đi thẳng xuống lưới bài
      if (resultsBarFirst && idx === tabs.length - 1) return resultsBarFirst;
      const preferredCol = idx <= 1 ? 0 : idx === 2 ? 1 : 2;
      return getLeftPanelEntry('top', preferredCol) ?? resultsBarFirst ?? getDockButton('ctrl-toggle-play');
    }
    return null;
  }

  // 3. THANH KẾT QUẢ TÌM KIẾM (← Gợi ý khác | Xóa)
  if (zone === 'results-bar') {
    const items = getZoneFocusables('results-bar');
    const idx = items.indexOf(current);
    if (direction === 'left') {
      return itemAt(items, idx - 1);
    }
    if (direction === 'right') {
      return idx >= 0 && idx < items.length - 1
        ? itemAt(items, idx + 1)
        : getRightPanelEntry('left');
    }
    if (direction === 'up') {
      return getActiveTabOrFallback();
    }
    if (direction === 'down') {
      return getLeftPanelEntry('top', 0) ?? getDockButton('ctrl-toggle-play');
    }
    return null;
  }

  // 4. DANH SÁCH DÒNG GỢI Ý TÌM KIẾM
  if (zone === 'suggestions') {
    const items = getZoneFocusables('suggestions');
    const idx = items.indexOf(current);
    if (direction === 'up') {
      return idx > 0 ? itemAt(items, idx - 1) : getActiveTabOrFallback();
    }
    if (direction === 'down') {
      return idx >= 0 && idx < items.length - 1
        ? itemAt(items, idx + 1)
        : getDockButton('ctrl-toggle-play');
    }
    if (direction === 'right') {
      return getRightPanelEntry('left');
    }
    return null;
  }

  // 5. LƯỚI BÀI HÁT 3 CỘT (đúng tọa độ cột/hàng, không bao giờ bị thanh Dock nổi cướp focus)
  if (zone === 'grid') {
    const cards = getZoneFocusables('grid');
    const idx = cards.indexOf(current);
    if (idx === -1) return itemAt(cards, 0);

    const col = idx % 3;
    const row = Math.floor(idx / 3);
    const lastRow = Math.floor((cards.length - 1) / 3);

    if (direction === 'left') {
      return col > 0 ? itemAt(cards, idx - 1) : null;
    }
    if (direction === 'right') {
      if (col < 2 && idx + 1 < cards.length) {
        return itemAt(cards, idx + 1);
      }
      return getRightPanelEntry('left');
    }
    if (direction === 'up') {
      if (idx >= 3) {
        return itemAt(cards, idx - 3);
      }
      const resultsBarFirst = itemAt(getZoneFocusables('results-bar'), 0);
      if (resultsBarFirst && col === 2) return resultsBarFirst;
      const tabIdx = col === 0 ? 0 : col === 1 ? 2 : 4;
      return getActiveTabOrFallback(tabIdx);
    }
    if (direction === 'down') {
      if (idx + 3 < cards.length) {
        return itemAt(cards, idx + 3);
      }
      if (row < lastRow) {
        return lastItem(cards);
      }
      const searchMore = itemAt(getZoneFocusables('search-more'), 0);
      if (searchMore) return searchMore;
      const dockId =
        col === 0 ? 'ctrl-toggle-play' : col === 1 ? 'ctrl-replay' : 'ctrl-next';
      return getDockButton(dockId);
    }
    return null;
  }

  // 6. NÚT TÌM THÊM YOUTUBE DƯỚI LƯỚI BÀI
  if (zone === 'search-more') {
    if (direction === 'up') return getLeftPanelEntry('bottom', 0);
    if (direction === 'down') return getDockButton('ctrl-toggle-play');
    if (direction === 'right') return getRightPanelEntry('bottom-left');
    return null;
  }

  // 7. BÀN PHÍM ẢO 5 HÀNG CHUẨN MA TRẬN
  if (zone === 'keyboard') {
    const rows = getKeyboardRows();
    const r = Number(current.getAttribute('data-tv-kbd-row') ?? '-1');
    const row = rows[r];
    if (!row) return null;

    const cIdx = row.indexOf(current);
    const isSpace = current.getAttribute('data-tv-id') === 'kbd-space';

    if (direction === 'left') {
      rememberedKbdXRatio = null;
      if (cIdx > 0) return itemAt(row, cIdx - 1);
      return getLeftPanelEntry('right-edge');
    }
    if (direction === 'right') {
      rememberedKbdXRatio = null;
      if (cIdx >= 0 && cIdx < row.length - 1) return itemAt(row, cIdx + 1);
      return null;
    }
    if (direction === 'up') {
      if (r === 0) {
        rememberedKbdXRatio = null;
        return getTopBarQr();
      }
      const targetRatio =
        isSpace && rememberedKbdXRatio !== null
          ? rememberedKbdXRatio
          : getKeyboardXRatio(current);
      rememberedKbdXRatio = null;
      return pickKeyByXRatio(rows[r - 1], targetRatio);
    }
    if (direction === 'down') {
      if (r < rows.length - 1) {
        const currentRatio = getKeyboardXRatio(current);
        const nextKey = pickKeyByXRatio(rows[r + 1], currentRatio);
        // Nếu đi từ hàng Z-M xuống Space -> nhớ lại vị trí cột để bấm Lên quay đúng phím cũ
        if (nextKey?.getAttribute('data-tv-id') === 'kbd-space') {
          rememberedKbdXRatio = currentRatio;
        } else {
          rememberedKbdXRatio = null;
        }
        return nextKey;
      }
      rememberedKbdXRatio = null;
      const kbdId = current.getAttribute('data-tv-id');
      if (kbdId === 'kbd-clear-all') return getDockButton('ctrl-next');
      if (kbdId === 'kbd-search') return getDockButton('ctrl-queue');
      return getDockButton('ctrl-fullscreen');
    }
    return null;
  }

  // 8. DANH SÁCH HÀNG CHỜ (đúng hàng × cột nút: ≡ | ★ | ▶ | 🗑)
  if (zone === 'queue') {
    const rows = getQueueRows();
    const rowIdx = rows.findIndex((row) => row.includes(current));
    const row = rows[rowIdx];
    if (!row) return itemAt(rows[0], 0);

    const btnIdx = row.indexOf(current);
    const currentCol = Number(current.getAttribute('data-tv-queue-col') ?? '0');

    if (direction === 'left') {
      if (btnIdx > 0) return itemAt(row, btnIdx - 1);
      return getLeftPanelEntry('right-edge');
    }
    if (direction === 'right') {
      if (btnIdx >= 0 && btnIdx < row.length - 1) return itemAt(row, btnIdx + 1);
      return null;
    }
    if (direction === 'up') {
      if (rowIdx === 0) return getTopBarQr();
      const prevRow = rows[rowIdx - 1];
      if (!prevRow) return getTopBarQr();
      return (
        prevRow.find(
          (b) => Number(b.getAttribute('data-tv-queue-col') ?? '-1') === currentCol,
        ) ??
        prevRow.find(
          (b) => Number(b.getAttribute('data-tv-queue-col') ?? '-1') >= currentCol,
        ) ??
        lastItem(prevRow)
      );
    }
    if (direction === 'down') {
      if (rowIdx < rows.length - 1) {
        const nextRow = rows[rowIdx + 1];
        if (!nextRow) return getDockButton('ctrl-queue');
        return (
          nextRow.find(
            (b) => Number(b.getAttribute('data-tv-queue-col') ?? '-1') === currentCol,
          ) ??
          nextRow.find(
            (b) => Number(b.getAttribute('data-tv-queue-col') ?? '-1') >= currentCol,
          ) ??
          lastItem(nextRow)
        );
      }
      return getDockButton('ctrl-queue');
    }
    return null;
  }

  // 9. THANH DOCK ĐIỀU KHIỂN ĐÁY (5 nút: Dừng/Tiếp tục | Phát lại | Qua bài | Thu phóng | Đã chọn)
  if (zone === 'bottombar') {
    const dockItems = getZoneFocusables('bottombar');
    const idx = dockItems.indexOf(current);
    if (direction === 'left') {
      return itemAt(dockItems, idx - 1);
    }
    if (direction === 'right') {
      return idx >= 0 && idx < dockItems.length - 1
        ? itemAt(dockItems, idx + 1)
        : null;
    }
    if (direction === 'down') {
      return null;
    }
    if (direction === 'up') {
      const id = current.getAttribute('data-tv-id');
      if (id === 'ctrl-toggle-play') return getLeftPanelEntry('bottom', 0);
      if (id === 'ctrl-replay') return getLeftPanelEntry('bottom', 1);
      if (id === 'ctrl-next') return getLeftPanelEntry('bottom', 2);
      if (id === 'ctrl-fullscreen') return getRightPanelEntry('bottom-left');
      if (id === 'ctrl-queue') return getRightPanelEntry('bottom-right');
      return getLeftPanelEntry('bottom', 0);
    }
    return null;
  }

  return null;
}

function resolveDirection(event: KeyboardEvent): Direction | null {
  const { key, keyCode } = event;
  if (key === 'ArrowUp' || key === 'Up' || keyCode === 38) return 'up';
  if (key === 'ArrowDown' || key === 'Down' || keyCode === 40) return 'down';
  if (key === 'ArrowLeft' || key === 'Left' || keyCode === 37) return 'left';
  if (key === 'ArrowRight' || key === 'Right' || keyCode === 39) return 'right';
  return null;
}

/**
 * Hệ thống điều hướng Remote TV Samsung (Zone-Aware Deterministic Spatial Navigation):
 * - Chặn sự kiện ở pha capture để trình duyệt Tizen không bao giờ tự nhảy focus tranh chấp.
 * - Hỗ trợ cả event.key và event.keyCode (37/38/39/40/13/10009) của Remote Samsung TV.
 * - Nhấn nút Trở về (Back) từ bất kỳ danh sách nào -> nhảy thẳng xuống thanh Dock điều khiển đáy.
 */
export function useSpatialNavigation(): void {
  const isQrModalOpen = useKaraokeStore((s) => s.isQrModalOpen);
  const rightPanelMode = useKaraokeStore((s) => s.rightPanelMode);
  const queueLength = useKaraokeStore((s) => s.queue.length);
  const committedSearchQuery = useKaraokeStore((s) => s.committedSearchQuery);

  // 1. Đăng ký phím cứng Remote Samsung Tizen an toàn (không chặn VolumeUp/VolumeDown của loa TV)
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

  // 2. Tự động giữ focus hợp lệ khi mở app, bật/tắt Modal QR, đổi bảng Hàng chờ, hoặc xóa bài đang focus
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

      let preferred: HTMLElement | null = null;
      if (isQrModalOpen) {
        preferred =
          candidates.find((el) => el.dataset.tvDefaultFocus === 'true') ??
          itemAt(candidates, 0);
      } else if (rightPanelMode === 'queue') {
        preferred =
          itemAt(getZoneFocusables('queue'), 0) ??
          getDockButton('ctrl-queue') ??
          itemAt(candidates, 0);
      } else if (committedSearchQuery) {
        const kbdSearchBtn = document.querySelector<HTMLElement>(
          '[data-tv-id="kbd-search"]',
        );
        preferred =
          itemAt(getZoneFocusables('grid'), 0) ??
          (isElementVisibleAndEnabled(kbdSearchBtn) ? kbdSearchBtn : null) ??
          itemAt(getZoneFocusables('results-bar'), 0) ??
          getActiveTabOrFallback() ??
          itemAt(candidates, 0);
      } else {
        preferred =
          candidates.find((el) => el.dataset.tvDefaultFocus === 'true') ??
          itemAt(candidates, 0);
      }
      setActiveFocusElement(preferred);
    }, 60);

    return () => window.clearTimeout(timer);
  }, [isQrModalOpen, rightPanelMode, queueLength, committedSearchQuery]);

  // 3. Đồng bộ focus khi người dùng click trực tiếp bằng chuột / Magic Remote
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

  // 4. Bộ lắng nghe phím Remote ở pha CAPTURE (ưu tiên tuyệt đối trước spatial nav mặc định của Tizen)
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const store = useKaraokeStore.getState();
      const { key, keyCode } = event;

      const consumeEvent = () => {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
      };

      // Phím Back (Samsung Tizen 10009, XF86Back, Escape)
      const isBackKey =
        key === 'Escape' ||
        key === 'XF86Back' ||
        key === 'GoBack' ||
        keyCode === 10009 ||
        keyCode === 27;
      if (isBackKey) {
        consumeEvent();
        if (store.grabbedQueueId) {
          store.setGrabbedQueueId(null);
          return;
        }
        if (store.isQrModalOpen) {
          store.setQrModalOpen(false);
          window.setTimeout(() => {
            setActiveFocusElement(getTopBarQr());
          }, 40);
          return;
        }
        if (store.isFullscreen) {
          store.toggleFullscreen(false);
          return;
        }

        // Nhấn nút Trở về (Back) từ bất kỳ vùng nào ngoài thanh Dock -> nhảy thẳng xuống thanh Dock!
        const currentFocused = document.querySelector<HTMLElement>(
          '[data-tv-focusable="true"][data-focused="true"]',
        );
        const currentZone = currentFocused ? getZone(currentFocused) : '';

        if (currentZone !== 'bottombar') {
          const dockBtn = getDockButton('ctrl-toggle-play');
          if (dockBtn) {
            setActiveFocusElement(dockBtn);
            return;
          }
        }

        // Đã đứng sẵn ở thanh Dock mà nhấn Back thêm lần nữa -> đóng Hàng chờ hoặc xóa từ khóa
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

      const direction = resolveDirection(event);
      const isEnterKey = key === 'Enter' || keyCode === 13;

      // Khi đang giữ nút 3 gạch (≡) để sắp xếp thứ tự bài trong Hàng chờ
      if (
        store.grabbedQueueId &&
        store.rightPanelMode === 'queue' &&
        !store.isQrModalOpen
      ) {
        const grabbedId = store.grabbedQueueId;
        if (direction === 'up' || direction === 'down') {
          consumeEvent();
          const currentIndex = store.queue.findIndex(
            (item) => item.queueId === grabbedId,
          );
          if (currentIndex !== -1) {
            const delta = direction === 'up' ? -1 : 1;
            const targetIndex = Math.max(
              0,
              Math.min(store.queue.length - 1, currentIndex + delta),
            );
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
        if (direction === 'left' || direction === 'right') {
          consumeEvent();
          return;
        }
        if (isEnterKey) {
          consumeEvent();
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

      // Phím media của Remote Samsung Tizen
      if (keyCode === 10252 || key === 'MediaPlayPause') {
        consumeEvent();
        store.togglePlay();
        return;
      }
      if (keyCode === 415 || key === 'MediaPlay') {
        consumeEvent();
        store.togglePlay(true);
        return;
      }
      if (keyCode === 19 || key === 'MediaPause') {
        consumeEvent();
        store.togglePlay(false);
        return;
      }
      if (keyCode === 417 || keyCode === 10233 || key === 'MediaTrackNext') {
        consumeEvent();
        store.nextSong();
        return;
      }
      if (keyCode === 412 || key === 'MediaRewind') {
        consumeEvent();
        store.replaySong();
        return;
      }

      // Khi đang Fullscreen, nhấn Enter/Space để tạm dừng/tiếp tục
      if (store.isFullscreen && !store.isQrModalOpen) {
        if (isEnterKey || key === ' ') {
          consumeEvent();
          store.togglePlay();
        } else if (direction) {
          consumeEvent();
        }
        return;
      }

      // Phím mũi tên D-Pad
      if (direction) {
        consumeEvent();
        const candidates = getFocusableElements(store.isQrModalOpen);
        if (candidates.length === 0) return;

        // Khi mở Modal QR, khóa focus luôn tại nút Đóng
        if (store.isQrModalOpen) {
          setActiveFocusElement(itemAt(candidates, 0));
          return;
        }

        const current = document.querySelector<HTMLElement>(
          '[data-tv-focusable="true"][data-focused="true"]',
        );

        if (!current || !candidates.includes(current)) {
          setActiveFocusElement(getActiveTabOrFallback() ?? itemAt(candidates, 0));
          return;
        }

        const next = findNextDeterministic(current, direction);
        if (next && isElementVisibleAndEnabled(next)) {
          setActiveFocusElement(next);
        }
        return;
      }

      // Phím OK / Enter -> bấm nút đang focus kèm hiệu ứng scale(0.96) 110ms
      if (isEnterKey) {
        const current = document.querySelector<HTMLElement>(
          '[data-tv-focusable="true"][data-focused="true"]',
        );
        if (current && isElementVisibleAndEnabled(current)) {
          consumeEvent();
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
          consumeEvent();
          if (store.searchQuery.length > 0) {
            store.setSearchQuery(store.searchQuery.slice(0, -1));
          }
          return;
        }
        if (key.length === 1 && /^[a-zA-Z0-9 ]$/.test(key)) {
          consumeEvent();
          store.setSearchQuery(`${store.searchQuery}${key.toLowerCase()}`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () =>
      window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, []);
}
