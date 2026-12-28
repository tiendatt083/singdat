export function buildMobileJoinUrl(roomCode: string | null): string {
  // Dùng trực tiếp literal import.meta.env.VITE_MOBILE_URL để Vite thay thế tĩnh khi build production (.wgt)
  let configured: string | undefined;
  try {
    configured = import.meta.env.VITE_MOBILE_URL?.trim();
  } catch {
    configured = undefined;
  }

  const base =
    configured && configured.length > 0
      ? configured.replace(/\/+$/, '')
      : typeof window !== 'undefined'
        ? `${window.location.protocol}//${window.location.hostname}:5174`
        : 'http://localhost:5174';

  return roomCode ? `${base}/room/${roomCode}` : base;
}
