import { useKaraokeStore } from '../store/useKaraokeStore';

const NUMBER_ROW = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'] as const;
const ROW_1 = ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'] as const;
const ROW_2 = ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'] as const;
const ROW_3 = ['Z', 'X', 'C', 'V', 'B', 'N', 'M'] as const;

function formatUppercaseNoDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'D')
    .toUpperCase();
}

/**
 * Bàn phím ảo QWERTY + hàng số trực tiếp cho Remote TV:
 * - Thanh tìm kiếm tự động hiển thị CHỮ IN HOA KHÔNG DẤU ("Tim kiem ten bai hat...").
 * - Có sẵn hàng số 1-0 ngay trên đầu (không cần nút 123).
 * - Đúng 1 nút Xóa hết, phím Cách không chữ và 1 nút Xóa chỉ có icon.
 */
export function VirtualKeyboard() {
  const searchQuery = useKaraokeStore((s) => s.searchQuery);
  const setSearchQuery = useKaraokeStore((s) => s.setSearchQuery);
  const submitSearch = useKaraokeStore((s) => s.submitSearch);

  const displayQuery = formatUppercaseNoDiacritics(searchQuery);
  const canSearch = searchQuery.trim().length > 0;

  const handleAppendChar = (char: string) => {
    setSearchQuery(`${displayQuery}${char.toUpperCase()}`);
  };

  const handleBackspace = () => {
    if (searchQuery.length > 0) {
      setSearchQuery(searchQuery.slice(0, -1));
    }
  };

  const handleSpace = () => {
    if (searchQuery.length > 0 && !searchQuery.endsWith(' ')) {
      setSearchQuery(`${searchQuery} `);
    }
  };

  const handleClearAll = () => {
    if (searchQuery.length > 0) {
      setSearchQuery('');
    }
  };

  const keyBtnClass =
    'sd-focusable sd-surface rounded-lg xl:rounded-xl text-[15px] xl:text-[18px] font-bold text-ink-primary flex items-center justify-center select-none';

  return (
    <div
      data-tv-zone="keyboard"
      data-testid="virtual-keyboard"
      className="sd-panel-enter sd-surface rounded-2xl p-2.5 xl:p-3.5 flex flex-col space-y-2 h-full min-h-0"
    >
      {/* Ô hiển thị từ khóa đang gõ */}
      <div
        data-testid="search-display"
        className="w-full h-9 xl:h-11 rounded-xl bg-[#122B38]/80 border border-surface px-3.5 flex items-center space-x-2.5 shrink-0"
      >
        <svg
          className="w-4 h-4 xl:w-5 xl:h-5 text-accent-primary shrink-0"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="11" cy="11" r="8" />
          <line x1="21" y1="21" x2="16.65" y2="16.65" />
        </svg>
        {displayQuery ? (
          <span className="text-[16px] xl:text-[19px] text-ink-primary truncate font-bold tracking-wide">
            {displayQuery}
            <span className="inline-block w-0.5 h-5 bg-accent-primary ml-1 align-middle animate-pulse" />
          </span>
        ) : (
          <span className="text-[14px] xl:text-[16px] text-ink-secondary/80 truncate">
            Tim kiem ten bai hat...
          </span>
        )}
      </div>

      {/* 5 hàng phím: Hàng số 1-0, Q-P, A-L, Z-M, và hàng đáy (Xóa hết | Space | Xóa) */}
      <div className="flex-1 min-h-0 flex flex-col justify-between space-y-1.5">
        {/* Hàng số 1-0 */}
        <div className="grid grid-cols-10 gap-1.5 flex-1">
          {NUMBER_ROW.map((numChar, colIdx) => (
            <button
              key={numChar}
              type="button"
              data-tv-focusable="true"
              data-tv-kbd-row="0"
              data-tv-kbd-col={colIdx}
              data-tv-id={`kbd-${numChar}`}
              data-testid={`kbd-key-${numChar}`}
              onClick={() => handleAppendChar(numChar)}
              className={`${keyBtnClass} text-accent-primary/90`}
            >
              {numChar}
            </button>
          ))}
        </div>

        {/* Hàng Q-P */}
        <div className="grid grid-cols-10 gap-1.5 flex-1">
          {ROW_1.map((keyChar, colIdx) => (
            <button
              key={keyChar}
              type="button"
              data-tv-focusable="true"
              data-tv-kbd-row="1"
              data-tv-kbd-col={colIdx}
              data-tv-id={`kbd-${keyChar}`}
              data-testid={`kbd-key-${keyChar}`}
              onClick={() => handleAppendChar(keyChar)}
              className={keyBtnClass}
            >
              {keyChar}
            </button>
          ))}
        </div>

        {/* Hàng A-L (căn giữa) */}
        <div className="grid grid-cols-9 gap-1.5 px-3 xl:px-5 flex-1">
          {ROW_2.map((keyChar, colIdx) => (
            <button
              key={keyChar}
              type="button"
              data-tv-focusable="true"
              data-tv-kbd-row="2"
              data-tv-kbd-col={colIdx}
              data-tv-id={`kbd-${keyChar}`}
              data-testid={`kbd-key-${keyChar}`}
              onClick={() => handleAppendChar(keyChar)}
              className={keyBtnClass}
            >
              {keyChar}
            </button>
          ))}
        </div>

        {/* Hàng Z-M + nút Xóa (⌫) nằm ngay cạnh chữ M */}
        <div className="flex items-stretch space-x-1.5 pl-10 xl:pl-16 pr-1 flex-1">
          <div className="grid grid-cols-7 gap-1.5 flex-1">
            {ROW_3.map((keyChar, colIdx) => (
              <button
                key={keyChar}
                type="button"
                data-tv-focusable="true"
                data-tv-kbd-row="3"
                data-tv-kbd-col={colIdx}
                data-tv-id={`kbd-${keyChar}`}
                data-testid={`kbd-key-${keyChar}`}
                onClick={() => handleAppendChar(keyChar)}
                className={keyBtnClass}
              >
                {keyChar}
              </button>
            ))}
          </div>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-kbd-row="3"
            data-tv-kbd-col="7"
            data-tv-id="kbd-backspace"
            data-testid="kbd-backspace"
            aria-label="Xóa"
            onClick={handleBackspace}
            className="w-14 xl:w-16 shrink-0 sd-focusable sd-surface rounded-lg xl:rounded-xl flex items-center justify-center select-none"
          >
            <svg
              className="w-5 h-5 xl:w-6 xl:h-6 text-ink-primary shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M21 4H8l-7 8 7 8h13a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2z" />
              <line x1="18" y1="9" x2="12" y2="15" />
              <line x1="12" y1="9" x2="18" y2="15" />
            </svg>
          </button>
        </div>

        {/* Hàng đáy: Xóa hết (gọn) | Phím Cách (sd-focusable-row không phóng dính mép) | Icon Tìm kiếm (gọn) */}
        <div className="flex items-stretch space-x-2 flex-1">
          <button
            type="button"
            data-tv-focusable="true"
            data-tv-kbd-row="4"
            data-tv-kbd-col="0"
            data-tv-id="kbd-clear-all"
            data-testid="kbd-clear"
            onClick={handleClearAll}
            className="w-[86px] xl:w-[100px] shrink-0 sd-focusable sd-surface rounded-lg xl:rounded-xl text-[13px] xl:text-[14px] font-semibold text-accent-secondary flex items-center justify-center select-none whitespace-nowrap"
          >
            Xóa hết
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-kbd-row="4"
            data-tv-kbd-col="1"
            data-tv-id="kbd-space"
            data-testid="kbd-space"
            aria-label="Phím cách"
            onClick={handleSpace}
            className="flex-1 sd-focusable-row sd-surface rounded-lg xl:rounded-xl flex items-center justify-center select-none"
          >
            {/* Vạch ngang biểu tượng phím cách tối giản, không chữ */}
            <span
              aria-hidden="true"
              className="w-16 xl:w-24 h-1 rounded-full bg-white/30"
            />
          </button>

          <button
            type="button"
            data-tv-focusable="true"
            data-tv-kbd-row="4"
            data-tv-kbd-col="2"
            data-tv-id="kbd-search"
            data-testid="kbd-search"
            aria-label="Tìm kiếm ngay"
            title="Tìm kiếm ngay"
            disabled={!canSearch}
            onClick={() => {
              if (canSearch) {
                submitSearch(searchQuery);
                window.dispatchEvent(new CustomEvent('singdat:focus-first-result'));
              }
            }}
            className="w-14 xl:w-16 shrink-0 sd-focusable rounded-lg xl:rounded-xl bg-accent-primary/20 border border-accent-primary text-accent-primary flex items-center justify-center select-none disabled:opacity-35 disabled:pointer-events-none"
          >
            <svg
              className="w-5 h-5 xl:w-6 xl:h-6 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7.5" />
              <line x1="20.5" y1="20.5" x2="16.4" y2="16.4" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}
