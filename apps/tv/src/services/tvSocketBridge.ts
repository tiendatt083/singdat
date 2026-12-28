import { io, type Socket } from 'socket.io-client';
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type PlayerStatus,
  type ServerToClientEvents,
} from '@singdat/shared';
import {
  useKaraokeStore,
  type KaraokeMasterState,
} from '../store/useKaraokeStore';

const ROOM_SESSION_KEY = 'singdat_tv_room_session_v1';
const STATE_SYNC_THROTTLE_MS = 150;
const HEALTH_PING_TIMEOUT_MS = 6000;

interface SavedRoomSession {
  roomCode: string;
  hostToken: string;
  clientId: string;
}

type TvSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

function getServerBaseUrl(): string {
  // Dùng trực tiếp literal import.meta.env.VITE_SERVER_URL để Vite thay thế tĩnh khi build production (.wgt)
  let configured: string | undefined;
  try {
    configured = import.meta.env.VITE_SERVER_URL?.trim();
  } catch {
    configured = undefined;
  }
  return (configured || 'http://localhost:3001').replace(/\/+$/, '');
}

function readSavedRoomSession(): SavedRoomSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(ROOM_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRoomSession>;
    if (
      typeof parsed.roomCode === 'string' &&
      /^\d{6}$/.test(parsed.roomCode) &&
      typeof parsed.hostToken === 'string' &&
      typeof parsed.clientId === 'string'
    ) {
      return {
        roomCode: parsed.roomCode,
        hostToken: parsed.hostToken,
        clientId: parsed.clientId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function saveRoomSession(session: SavedRoomSession): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(ROOM_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Bỏ qua khi không ghi được localStorage
  }
}

function buildSyncFingerprint(state: KaraokeMasterState): string {
  const queueSig = state.queue
    .map((item) => `${item.queueId}:${item.priority ? '1' : '0'}`)
    .join(',');
  return [
    state.currentSong?.queueId ?? 'none',
    state.isPlaying ? '1' : '0',
    state.volume,
    state.isFullscreen ? '1' : '0',
    Math.floor(state.currentTime),
    Math.floor(state.duration),
    queueSig,
  ].join('|');
}

function derivePlayerStatus(state: KaraokeMasterState): PlayerStatus {
  if (!state.currentSong) return 'idle';
  return state.isPlaying ? 'playing' : 'paused';
}

/**
 * Module đồng bộ Socket tách rời hoàn toàn khỏi Zustand Master Store:
 * - Gửi GET /api/health khi mở app để đánh thức server Render miễn phí.
 * - Kết nối Socket.IO và gọi room:reclaim (nếu có phòng cũ) hoặc room:create lấy mã 6 số.
 * - Chuyển lệnh cmd:queue & cmd:control từ điện thoại thẳng vào useKaraokeStore.
 * - Đăng ký useKaraokeStore.subscribe với throttle 150ms để đẩy state:sync ra điện thoại.
 * - Khi server offline hoặc rớt mạng: âm thầm cập nhật connectionStatus = 'offline', tuyệt đối không throw lỗi.
 */
class TvSocketBridge {
  private socket: TvSocket | null = null;
  private unsubscribeStore: (() => void) | null = null;
  private activeRoomCode: string | null = null;
  private lastFingerprint = '';
  private throttleTimer: number | null = null;
  private pendingSync = false;
  private started = false;

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    const serverUrl = getServerBaseUrl();
    useKaraokeStore.getState().setConnectionInfo({
      connectionStatus: 'connecting',
    });

    // Đánh thức server miễn phí trên Render không chặn luồng chính
    void this.wakeUpServer(serverUrl).finally(() => {
      if (!this.started) return;
      this.connectSocket(serverUrl);
    });

    this.subscribeToMasterStore();
  }

  stop(): void {
    this.started = false;
    this.activeRoomCode = null;
    this.lastFingerprint = '';
    this.pendingSync = false;

    if (this.throttleTimer !== null && typeof window !== 'undefined') {
      window.clearTimeout(this.throttleTimer);
      this.throttleTimer = null;
    }

    if (this.unsubscribeStore) {
      this.unsubscribeStore();
      this.unsubscribeStore = null;
    }

    if (this.socket) {
      try {
        this.socket.removeAllListeners();
        this.socket.disconnect();
      } catch {
        // Bỏ qua
      }
      this.socket = null;
    }
  }

  private async wakeUpServer(serverUrl: string): Promise<void> {
    let controller: AbortController | null = null;
    let timerId: number | null = null;
    try {
      if (typeof AbortController !== 'undefined') {
        controller = new AbortController();
        timerId = window.setTimeout(() => controller?.abort(), HEALTH_PING_TIMEOUT_MS);
      }
      await fetch(`${serverUrl}/api/health`, {
        method: 'GET',
        ...(controller ? { signal: controller.signal } : {}),
      });
    } catch {
      // Server chưa bật hoặc đang ngủ -> Socket.IO sẽ tiếp tục tự reconnect im lặng
    } finally {
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    }
  }

  private connectSocket(serverUrl: string): void {
    try {
      const socket: TvSocket = io(serverUrl, {
        transports: ['websocket', 'polling'],
        reconnection: true,
        reconnectionAttempts: Infinity,
        reconnectionDelay: 1500,
        reconnectionDelayMax: 10_000,
        timeout: 6000,
      });

      this.socket = socket;

      socket.on('connect', () => {
        this.establishRoom(socket);
      });

      socket.on('disconnect', () => {
        useKaraokeStore.getState().setConnectionInfo({
          connectionStatus: 'offline',
        });
      });

      socket.on('connect_error', () => {
        useKaraokeStore.getState().setConnectionInfo({
          connectionStatus: 'offline',
        });
      });

      // Nhận lệnh hàng đợi từ điện thoại -> gọi thẳng action của useKaraokeStore
      socket.on(SOCKET_EVENTS.CMD_QUEUE, (payload) => {
        try {
          const store = useKaraokeStore.getState();
          switch (payload.action) {
            case 'add':
              store.enqueueSong(payload.song, {
                queueId: payload.queueId,
                addedBy: payload.addedBy || payload.fromClientName,
                addedByClientId: payload.fromClientId,
                priority: payload.priority,
              });
              break;
            case 'prioritize':
              store.prioritizeSong(payload.queueId);
              break;
            case 'play_now':
              store.playQueueItemNow(payload.queueId);
              break;
            case 'move':
              store.moveQueueItem(payload.queueId, payload.toIndex);
              break;
            case 'remove':
              store.removeFromQueue(payload.queueId);
              break;
            case 'clear':
              store.clearQueue();
              break;
            default:
              break;
          }
        } catch {
          // Không để lỗi lệnh từ mạng làm ảnh hưởng TV
        }
      });

      // Nhận lệnh điều khiển từ điện thoại -> gọi thẳng action của useKaraokeStore
      socket.on(SOCKET_EVENTS.CMD_CONTROL, (payload) => {
        try {
          const store = useKaraokeStore.getState();
          switch (payload.action) {
            case 'play':
              store.togglePlay(true);
              break;
            case 'pause':
              store.togglePlay(false);
              break;
            case 'toggle_play':
              store.togglePlay();
              break;
            case 'replay':
              store.replaySong();
              break;
            case 'next':
              store.nextSong();
              break;
            case 'vol_up':
              store.changeVolume(payload.step ?? 10);
              break;
            case 'vol_down':
              store.changeVolume(-(payload.step ?? 10));
              break;
            case 'vol_set':
            case 'volume':
              store.setVolume(payload.volume);
              break;
            case 'toggle_fullscreen':
              store.toggleFullscreen(payload.isFullscreen);
              break;
            default:
              break;
          }
        } catch {
          // An toàn tuyệt đối
        }
      });

      // Cập nhật số lượng thiết bị đang kết nối khi có điện thoại vào/ra
      // và đẩy ngay state:sync mới nhất khi có điện thoại mới vào phòng để đảm bảo khớp 100% bài đang phát
      socket.on(SOCKET_EVENTS.STATE_SYNC, (payload) => {
        try {
          const mobileCount = payload.state.clients.filter(
            (client) => client.role === 'mobile',
          ).length;
          useKaraokeStore.getState().setConnectionInfo({
            connectedDevicesCount: mobileCount,
          });
          if (payload.reason === 'client_joined') {
            this.pushStateSyncNow();
          }
        } catch {
          // Bỏ qua
        }
      });
    } catch {
      useKaraokeStore.getState().setConnectionInfo({
        connectionStatus: 'offline',
      });
    }
  }

  private establishRoom(socket: TvSocket): void {
    const saved = readSavedRoomSession();

    const createFreshRoom = () => {
      socket.emit(
        SOCKET_EVENTS.ROOM_CREATE,
        {
          deviceName: 'Smart TV',
          clientId: saved?.clientId,
        },
        (ack) => {
          if (!ack?.ok) {
            useKaraokeStore.getState().setConnectionInfo({
              connectionStatus: 'offline',
            });
            return;
          }

          const { roomCode, hostToken, clientId, state } = ack.data;
          this.activeRoomCode = roomCode;
          saveRoomSession({ roomCode, hostToken, clientId });

          const mobileCount = state.clients.filter(
            (c) => c.role === 'mobile',
          ).length;

          useKaraokeStore.getState().setConnectionInfo({
            roomCode,
            connectionStatus: 'online',
            connectedDevicesCount: mobileCount,
          });

          this.pushStateSyncNow();
        },
      );
    };

    if (saved) {
      socket.emit(
        SOCKET_EVENTS.ROOM_RECLAIM,
        {
          roomCode: saved.roomCode,
          hostToken: saved.hostToken,
          clientId: saved.clientId,
          deviceName: 'Smart TV',
        },
        (ack) => {
          if (ack?.ok) {
            const { roomCode, hostToken, clientId, state } = ack.data;
            this.activeRoomCode = roomCode;
            saveRoomSession({ roomCode, hostToken, clientId });

            const mobileCount = state.clients.filter(
              (c) => c.role === 'mobile',
            ).length;

            useKaraokeStore.getState().setConnectionInfo({
              roomCode,
              connectionStatus: 'online',
              connectedDevicesCount: mobileCount,
            });

            this.pushStateSyncNow();
          } else {
            createFreshRoom();
          }
        },
      );
      return;
    }

    createFreshRoom();
  }

  private subscribeToMasterStore(): void {
    const initial = useKaraokeStore.getState();
    this.lastFingerprint = buildSyncFingerprint(initial);
    let lastCriticalKey = `${initial.currentSong?.queueId ?? 'none'}|${initial.isPlaying ? '1' : '0'}|${initial.isFullscreen ? '1' : '0'}`;

    this.unsubscribeStore = useKaraokeStore.subscribe((state) => {
      const nextFingerprint = buildSyncFingerprint(state);
      if (nextFingerprint === this.lastFingerprint) return;

      this.lastFingerprint = nextFingerprint;
      const nextCriticalKey = `${state.currentSong?.queueId ?? 'none'}|${state.isPlaying ? '1' : '0'}|${state.isFullscreen ? '1' : '0'}`;
      if (nextCriticalKey !== lastCriticalKey) {
        lastCriticalKey = nextCriticalKey;
        // Đẩy ngay lập tức không chờ throttle khi đổi bài / Dừng-Phát / Thu phóng
        this.pushStateSyncNow();
      } else {
        this.scheduleStateSync();
      }
    });
  }

  private scheduleStateSync(): void {
    if (!this.socket?.connected || !this.activeRoomCode) return;

    if (this.throttleTimer !== null) {
      this.pendingSync = true;
      return;
    }

    this.pushStateSyncNow();
    this.throttleTimer = window.setTimeout(() => {
      this.throttleTimer = null;
      if (this.pendingSync) {
        this.pendingSync = false;
        this.pushStateSyncNow();
      }
    }, STATE_SYNC_THROTTLE_MS);
  }

  private pushStateSyncNow(): void {
    if (!this.socket?.connected || !this.activeRoomCode) return;

    try {
      const state = useKaraokeStore.getState();
      this.socket.emit(SOCKET_EVENTS.STATE_SYNC, {
        roomCode: this.activeRoomCode,
        reason: 'tv_sync',
        state: {
          player: {
            status: derivePlayerStatus(state),
            currentItem: state.currentSong,
            currentTime: state.currentTime,
            duration: state.duration,
            volume: state.volume,
            isMuted: state.volume === 0,
            isFullscreen: state.isFullscreen,
            updatedAt: Date.now(),
          },
          queue: state.queue,
          history: state.history,
        },
      });
    } catch {
      // Im lặng bỏ qua lỗi mạng
    }
  }
}

export const tvSocketBridge = new TvSocketBridge();
export { getServerBaseUrl };
