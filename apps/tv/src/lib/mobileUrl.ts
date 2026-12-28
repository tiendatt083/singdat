export function buildMobileJoinUrl(roomCode: string | null): string {
  const configured = (import.meta as { env?: Record<string, string | undefined> })
    .env?.VITE_MOBILE_URL?.trim();

  const base =
    configured && configured.length > 0
      ? configured.replace(/\/+$/, '')
      : typeof window !== 'undefined'
        ? `${window.location.protocol}//${window.location.hostname}:5174`
        : 'http://localhost:5174';

  return roomCode ? `${base}/room/${roomCode}` : base;
}
