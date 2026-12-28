import type { CorsOptions } from 'cors';

const LOCAL_NETWORK_ORIGIN_REGEX =
  /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3}|10\.\d{1,3}\.\d{1,3}\.\d{1,3})(:\d+)?$/i;

/**
 * Kiểm tra origin hợp lệ cho cả Express REST API và Socket.IO:
 * - Luôn cho phép request không có Origin, `file://`, hoặc `null` (gói Samsung Tizen `.wgt`).
 * - Luôn cho phép `localhost`, `127.0.0.1` và IP mạng LAN gia đình.
 * - Nếu `CORS_ORIGIN=*` thì mở toàn bộ; nếu liệt kê domain (VD: https://singdat.vercel.app) thì khớp chính xác.
 */
export function isAllowedOrigin(
  origin: string | undefined,
  configured: string | string[],
): boolean {
  if (!origin) return true;

  const trimmed = origin.trim();
  if (trimmed === 'null' || trimmed.startsWith('file://')) {
    return true;
  }

  if (configured === '*') {
    return true;
  }

  if (LOCAL_NETWORK_ORIGIN_REGEX.test(trimmed)) {
    return true;
  }

  const allowedList = Array.isArray(configured) ? configured : [configured];
  return allowedList.some(
    (allowed) =>
      allowed.replace(/\/+$/, '').toLowerCase() ===
      trimmed.replace(/\/+$/, '').toLowerCase(),
  );
}

export function createCorsOptions(
  configured: string | string[],
  methods: string[],
): CorsOptions {
  return {
    origin: (origin, callback) => {
      if (isAllowedOrigin(origin, configured)) {
        callback(null, true);
      } else {
        callback(new Error(`Origin không được phép truy cập SingDat Server: ${origin ?? 'unknown'}`));
      }
    },
    methods,
    credentials: false,
  };
}
