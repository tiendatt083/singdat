const SESSION_ROOM_KEY = 'singdat_mobile_room_v1';
const CLIENT_ID_KEY = 'singdat_mobile_client_id_v1';
const ROOM_CODE_REGEX = /^\d{6}$/;

export function isValidRoomCode(code: string): boolean {
  return ROOM_CODE_REGEX.test(code.trim());
}

/**
 * Đọc mã phòng 6 số từ đường dẫn QR `/room/482915`, hash `#/room/482915` hoặc query `/?room=482915`.
 */
export function parseRoomCodeFromLocation(): string | null {
  if (typeof window === 'undefined') return null;

  const pathMatch = window.location.pathname.match(/^\/room\/(\d{6})\/?$/);
  if (pathMatch?.[1]) {
    return pathMatch[1];
  }

  const hashMatch = window.location.hash.match(/^#\/room\/(\d{6})\/?$/);
  if (hashMatch?.[1]) {
    return hashMatch[1];
  }

  const queryRoom = new URLSearchParams(window.location.search).get('room');
  if (queryRoom && isValidRoomCode(queryRoom)) {
    return queryRoom.trim();
  }

  return null;
}

export function navigateToRoomPath(roomCode: string | null): void {
  if (typeof window === 'undefined') return;
  const targetPath = roomCode ? `/room/${roomCode}` : '/';
  if (window.location.pathname !== targetPath || window.location.search) {
    window.history.pushState({ roomCode }, '', targetPath);
  }
}

export function saveSessionRoomCode(roomCode: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(SESSION_ROOM_KEY, roomCode);
  } catch {
    // Bỏ qua nếu trình duyệt chặn sessionStorage
  }
}

export function readSessionRoomCode(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = window.sessionStorage.getItem(SESSION_ROOM_KEY);
    return saved && isValidRoomCode(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function clearSessionRoomCode(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(SESSION_ROOM_KEY);
  } catch {
    // Bỏ qua
  }
}

export function getOrCreateMobileClientId(): string {
  if (typeof window === 'undefined') return 'mob_ssr';
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_KEY);
    if (existing) return existing;

    const created =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `mob_${crypto.randomUUID().slice(0, 8)}`
        : `mob_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    window.localStorage.setItem(CLIENT_ID_KEY, created);
    return created;
  } catch {
    return `mob_${Date.now().toString(36)}`;
  }
}

export function detectMobileDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Điện thoại';
  const ua = navigator.userAgent;
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/Samsung|SM-/i.test(ua)) return 'Samsung';
  if (/Android/i.test(ua)) return 'Android';
  return 'Điện thoại';
}
