import type { PlayerStatus, RoomState } from './room.js';
import type { QueueItem, Song } from './song.js';

/**
 * Danh sách hằng số tên sự kiện Socket.IO đồng bộ giữa TV, Mobile và Server.
 */
export const SOCKET_EVENTS = {
  ROOM_CREATE: 'room:create',
  ROOM_RECLAIM: 'room:reclaim',
  ROOM_JOIN: 'room:join',
  CMD_QUEUE: 'cmd:queue',
  CMD_CONTROL: 'cmd:control',
  STATE_SYNC: 'state:sync',
} as const;

export type SocketEventName = (typeof SOCKET_EVENTS)[keyof typeof SOCKET_EVENTS];

export type SocketErrorCode =
  | 'ROOM_NOT_FOUND'
  | 'ROOM_EXPIRED'
  | 'INVALID_ROOM_CODE'
  | 'INVALID_HOST_TOKEN'
  | 'INVALID_PAYLOAD'
  | 'UNAUTHORIZED_ACTION'
  | 'QUEUE_ITEM_NOT_FOUND'
  | 'TV_OFFLINE'
  | 'INTERNAL_ERROR';

export interface SocketError {
  code: SocketErrorCode;
  message: string;
}

export type SocketAck<T = undefined> =
  | (T extends undefined ? { ok: true } : { ok: true; data: T })
  | { ok: false; error: SocketError };

/* -------------------------------------------------------------------------- */
/* room:create (TV -> Server)                                                 */
/* -------------------------------------------------------------------------- */

export interface RoomCreatePayload {
  /** Tên hiển thị của TV Host (VD: "TV Phòng Khách") */
  deviceName?: string;
  /** Client ID lưu cục bộ nếu TV muốn giữ định danh ổn định */
  clientId?: string;
}

export interface RoomCreateResult {
  /** Mã phòng đúng 6 chữ số duy nhất (VD: "482915") */
  roomCode: string;
  /** Token bí mật chỉ trả về cho TV Host để reclaim phòng khi rớt mạng / reload */
  hostToken: string;
  clientId: string;
  state: RoomState;
}

export type RoomCreateAck = SocketAck<RoomCreateResult>;

/* -------------------------------------------------------------------------- */
/* room:reclaim (TV -> Server)                                                */
/* -------------------------------------------------------------------------- */

export interface RoomReclaimPayload {
  /** Mã phòng 6 chữ số cũ */
  roomCode: string;
  /** Token bí mật nhận từ room:create (nếu có) */
  hostToken?: string;
  deviceName?: string;
  clientId?: string;
}

export interface RoomReclaimResult {
  roomCode: string;
  hostToken: string;
  clientId: string;
  state: RoomState;
}

export type RoomReclaimAck = SocketAck<RoomReclaimResult>;

/* -------------------------------------------------------------------------- */
/* room:join (Mobile -> Server)                                               */
/* -------------------------------------------------------------------------- */

export interface RoomJoinPayload {
  /** Mã phòng 6 chữ số hiển thị trên TV */
  roomCode: string;
  /** Tên hiển thị của điện thoại (VD: "Điện thoại của Mẹ") */
  clientName?: string;
  /** Client ID lưu cục bộ để nhận diện khi reconnect */
  clientId?: string;
}

export interface RoomJoinResult {
  roomCode: string;
  clientId: string;
  state: RoomState;
}

export type RoomJoinAck = SocketAck<RoomJoinResult>;

/* -------------------------------------------------------------------------- */
/* cmd:queue (TV / Mobile -> Server -> TV)                                    */
/* -------------------------------------------------------------------------- */

export type QueueCommandPayload =
  | {
      roomCode: string;
      action: 'add';
      song: Song;
      /** Mã queueId đồng bộ nhất quán giữa Server -> TV -> Mobile */
      queueId?: string;
      addedBy?: string;
      /** Nếu true, chèn ngay vị trí ưu tiên phát tiếp theo */
      priority?: boolean;
    }
  | {
      roomCode: string;
      action: 'prioritize';
      queueId: string;
    }
  | {
      roomCode: string;
      action: 'play_now';
      queueId: string;
    }
  | {
      roomCode: string;
      action: 'remove';
      queueId: string;
    }
  | {
      roomCode: string;
      action: 'move';
      queueId: string;
      toIndex: number;
    }
  | {
      roomCode: string;
      action: 'clear';
    };

export interface QueueCommandResult {
  item?: QueueItem;
  queueLength: number;
}

export type QueueCommandAck = SocketAck<QueueCommandResult>;

/* -------------------------------------------------------------------------- */
/* cmd:control (TV / Mobile -> Server -> TV)                                  */
/* -------------------------------------------------------------------------- */

export type ControlCommandPayload =
  | {
      roomCode: string;
      action: 'play';
    }
  | {
      roomCode: string;
      action: 'pause';
    }
  | {
      roomCode: string;
      action: 'toggle_play';
    }
  | {
      roomCode: string;
      action: 'next';
    }
  | {
      roomCode: string;
      action: 'replay';
    }
  | {
      roomCode: string;
      action: 'seek';
      /** Thời điểm tua tới (giây) */
      timeSeconds: number;
    }
  | {
      roomCode: string;
      action: 'vol_up';
      /** Bước tăng âm lượng (mặc định 10) */
      step?: number;
    }
  | {
      roomCode: string;
      action: 'vol_down';
      /** Bước giảm âm lượng (mặc định 10) */
      step?: number;
    }
  | {
      roomCode: string;
      action: 'vol_set';
      /** Mức âm lượng 0..100 */
      volume: number;
    }
  | {
      roomCode: string;
      action: 'volume';
      /** Alias tương thích cho vol_set (0..100) */
      volume: number;
    }
  | {
      roomCode: string;
      action: 'mute';
      isMuted: boolean;
    }
  | {
      roomCode: string;
      action: 'toggle_fullscreen';
      /** Truyền giá trị cụ thể hoặc bỏ trống để đảo trạng thái */
      isFullscreen?: boolean;
    }
  | {
      /** TV Host báo trạng thái thực tế của YouTube IFrame Player về Server */
      roomCode: string;
      action: 'sync_player';
      status: PlayerStatus;
      currentTime: number;
      duration: number;
      errorMessage?: string;
    };

export type ControlCommandAck = SocketAck;

/* -------------------------------------------------------------------------- */
/* state:sync (TV -> Server -> Mobile & Server -> All)                        */
/* -------------------------------------------------------------------------- */

export type StateSyncReason =
  | 'room_created'
  | 'room_reclaimed'
  | 'client_joined'
  | 'client_left'
  | 'queue_added'
  | 'queue_prioritized'
  | 'queue_removed'
  | 'queue_moved'
  | 'queue_cleared'
  | 'playback_updated'
  | 'track_changed'
  | 'host_status_changed'
  | 'tv_sync';

export interface StateSyncToast {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'priority' | 'warning';
  /** Thời gian hiển thị mặc định theo Design System (2200ms) */
  durationMs: number;
}

export interface StateSyncPayload {
  state: RoomState;
  reason: StateSyncReason;
  actorName?: string;
  toast?: StateSyncToast;
  serverTime: number;
}

export interface TvStateSyncEmitPayload {
  roomCode: string;
  state: Partial<Pick<RoomState, 'player' | 'queue' | 'history'>>;
  reason?: StateSyncReason;
  toast?: StateSyncToast;
}

/* -------------------------------------------------------------------------- */
/* Socket.IO Typed Event Maps                                                 */
/* -------------------------------------------------------------------------- */

export interface ClientToServerEvents {
  [SOCKET_EVENTS.ROOM_CREATE]: (
    payload: RoomCreatePayload,
    ack?: (response: RoomCreateAck) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_RECLAIM]: (
    payload: RoomReclaimPayload,
    ack?: (response: RoomReclaimAck) => void,
  ) => void;
  [SOCKET_EVENTS.ROOM_JOIN]: (
    payload: RoomJoinPayload,
    ack?: (response: RoomJoinAck) => void,
  ) => void;
  [SOCKET_EVENTS.CMD_QUEUE]: (
    payload: QueueCommandPayload,
    ack?: (response: QueueCommandAck) => void,
  ) => void;
  [SOCKET_EVENTS.CMD_CONTROL]: (
    payload: ControlCommandPayload,
    ack?: (response: ControlCommandAck) => void,
  ) => void;
  [SOCKET_EVENTS.STATE_SYNC]: (
    payload: TvStateSyncEmitPayload,
    ack?: (response: SocketAck) => void,
  ) => void;
}

export interface ServerToClientEvents {
  [SOCKET_EVENTS.STATE_SYNC]: (payload: StateSyncPayload) => void;
  [SOCKET_EVENTS.CMD_QUEUE]: (payload: QueueCommandPayload & { fromClientId: string; fromClientName: string }) => void;
  [SOCKET_EVENTS.CMD_CONTROL]: (payload: ControlCommandPayload & { fromClientId: string; fromClientName: string }) => void;
}
