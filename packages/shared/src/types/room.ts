import type { QueueItem } from './song.js';

export type PlayerStatus =
  | 'idle'
  | 'loading'
  | 'playing'
  | 'paused'
  | 'ended'
  | 'error';

export type ClientRole = 'tv' | 'mobile';

export interface PlayerState {
  /** Trạng thái hiện tại của trình phát trên TV */
  status: PlayerStatus;
  /** Bài hát đang phát (null nếu chưa có bài) */
  currentItem: QueueItem | null;
  /** Thời gian đã phát hiện tại (giây) */
  currentTime: number;
  /** Tổng thời lượng video hiện tại (giây) */
  duration: number;
  /** Âm lượng 0..100 */
  volume: number;
  /** Trạng thái tắt tiếng */
  isMuted: boolean;
  /** Trạng thái phóng to toàn màn hình (Thu phóng trên TV) */
  isFullscreen: boolean;
  /** Thông báo lỗi trình phát nếu status === 'error' */
  errorMessage?: string;
  /** Thời điểm cập nhật trạng thái phát gần nhất (Unix timestamp ms) */
  updatedAt: number;
}

export interface ConnectedClient {
  clientId: string;
  role: ClientRole;
  name: string;
  connectedAt: number;
}

export interface RoomState {
  /** Mã phòng ngắn gọn dễ đọc & nhập trên Mobile (VD: "SD4829") */
  roomCode: string;
  /** Client ID hiện tại của TV Host (không chứa hostToken bí mật) */
  hostClientId: string | null;
  /** TV Host có đang kết nối trực tuyến hay không */
  isHostOnline: boolean;
  /** Trạng thái trình phát nhạc trên TV */
  player: PlayerState;
  /** Hàng đợi các bài sắp phát (đã sắp xếp ưu tiên) */
  queue: QueueItem[];
  /** Lịch sử các bài đã phát trong phiên */
  history: QueueItem[];
  /** Danh sách thiết bị đang kết nối vào phòng */
  clients: ConnectedClient[];
  /** Thời điểm tạo phòng (Unix timestamp ms) */
  createdAt: number;
  /** Thời điểm thay đổi trạng thái phòng gần nhất (Unix timestamp ms) */
  updatedAt: number;
}

export function createInitialPlayerState(now: number = Date.now()): PlayerState {
  return {
    status: 'idle',
    currentItem: null,
    currentTime: 0,
    duration: 0,
    volume: 80,
    isMuted: false,
    isFullscreen: false,
    updatedAt: now,
  };
}

export function createInitialRoomState(
  roomCode: string,
  hostClientId: string | null,
  now: number = Date.now(),
): RoomState {
  return {
    roomCode,
    hostClientId,
    isHostOnline: hostClientId !== null,
    player: createInitialPlayerState(now),
    queue: [],
    history: [],
    clients: [],
    createdAt: now,
    updatedAt: now,
  };
}
