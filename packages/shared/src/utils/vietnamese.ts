const COMBINING_DIACRITICS_REGEX = /[\u0300-\u036f]/g;
const NON_ALPHANUMERIC_SPACE_REGEX = /[^a-z0-9\s]/g;
const MULTIPLE_SPACES_REGEX = /\s+/g;

/**
 * Chuẩn hóa và bỏ dấu tiếng Việt toàn diện (bao gồm đ/Đ, tổ hợp Unicode NFC/NFD,
 * chữ hoa -> chữ thường, rút gọn khoảng trắng).
 *
 * Ví dụ:
 * - "Đắp Mộ Cuộc Tình (Karaoke)" -> "dap mo cuoc tinh karaoke"
 * - "Sóng Gió - Jack & K-ICM" -> "song gio jack k icm"
 */
export function normalizeVietnamese(input: string): string {
  if (!input) {
    return '';
  }

  return input
    .normalize('NFD')
    .replace(COMBINING_DIACRITICS_REGEX, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(NON_ALPHANUMERIC_SPACE_REGEX, ' ')
    .replace(MULTIPLE_SPACES_REGEX, ' ')
    .trim();
}

/**
 * Tách chuỗi tìm kiếm tiếng Việt đã bỏ dấu thành các từ khóa độc lập.
 */
export function tokenizeVietnamese(input: string): string[] {
  const normalized = normalizeVietnamese(input);
  if (!normalized) {
    return [];
  }
  return normalized.split(' ');
}

/**
 * Kiểm tra chuỗi mục tiêu có khớp tất cả từ khóa truy vấn không dấu hay không.
 * Hỗ trợ tìm nhanh bằng bàn phím không dấu trên TV và gõ tắt trên Mobile.
 */
export function matchesVietnameseQuery(target: string, query: string): boolean {
  const tokens = tokenizeVietnamese(query);
  if (tokens.length === 0) {
    return true;
  }

  const normalizedTarget = normalizeVietnamese(target);
  return tokens.every((token) => normalizedTarget.includes(token));
}
