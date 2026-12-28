import { randomBytes, randomInt, randomUUID } from 'node:crypto';
import {
  createInitialRoomState,
  MOTION,
  type ConnectedClient,
  type ControlCommandPayload,
  type QueueCommandPayload,
  type QueueItem,
  type RoomState,
  type SocketError,
  type StateSyncReason,
  type StateSyncToast,
  type TvStateSyncEmitPayload,
} from '@singdat/shared';
import { env } from '../config/env.js';

const ROOM_CODE_REGEX = /^\d{6}$/;

export interface ManagedRoom {
  roomCode: string;
  hostToken: string;
  tvSocketId: string | null;
  tvClientId: string;
  tvDeviceName: string;
  disconnectedAt: number | null;
  cleanupTimer: NodeJS.Timeout | null;
  /** Map socketId -> ConnectedClient */
  socketClients: Map<string, ConnectedClient>;
  state: RoomState;
}

export interface RoomActionOutcome {
  room: ManagedRoom;
  reason: StateSyncReason;
  actorName?: string;
  toast?: StateSyncToast;
  item?: QueueItem;
}

type Result<T> = { ok: true; data: T } | { ok: false; error: SocketError };

function makeToast(
  message: string,
  tone: StateSyncToast['tone'] = 'info',
): StateSyncToast {
  return {
    id: randomUUID(),
    message,
    tone,
    durationMs: MOTION.toast.autoHideMs,
  };
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export class RoomManager {
  private readonly rooms = new Map<string, ManagedRoom>();
  private readonly socketToRoom = new Map<string, string>();
  private readonly reclaimWindowMs: number;

  constructor(
    reclaimWindowMinutes: number = env.roomReclaimWindowMinutes,
  ) {
    this.reclaimWindowMs = reclaimWindowMinutes * 60 * 1000;
  }

  getActiveRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(roomCode: string): ManagedRoom | undefined {
    return this.rooms.get(roomCode.trim());
  }

  getRoomCodeForSocket(socketId: string): string | undefined {
    return this.socketToRoom.get(socketId);
  }

  private generateUniqueRoomCode(): string {
    for (let attempt = 0; attempt < 50; attempt += 1) {
      const code = String(randomInt(100000, 1000000));
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('Không thể sinh mã phòng 6 chữ số duy nhất.');
  }

  private syncClientsList(room: ManagedRoom): void {
    room.state.clients = Array.from(room.socketClients.values());
    room.state.updatedAt = Date.now();
  }

  createRoom(
    socketId: string,
    deviceName?: string,
    clientId?: string,
  ): { room: ManagedRoom; clientId: string; hostToken: string } {
    // Nếu socket TV này đang gắn phòng khác, tách ra sạch sẽ
    this.detachSocketFromCurrentRoom(socketId);

    const roomCode = this.generateUniqueRoomCode();
    const hostToken = randomBytes(16).toString('hex');
    const resolvedClientId = clientId?.trim() || `tv_${randomUUID().slice(0, 8)}`;
    const resolvedName = deviceName?.trim() || 'Smart TV';
    const now = Date.now();

    const state = createInitialRoomState(roomCode, resolvedClientId, now);
    const tvClient: ConnectedClient = {
      clientId: resolvedClientId,
      role: 'tv',
      name: resolvedName,
      connectedAt: now,
    };

    const room: ManagedRoom = {
      roomCode,
      hostToken,
      tvSocketId: socketId,
      tvClientId: resolvedClientId,
      tvDeviceName: resolvedName,
      disconnectedAt: null,
      cleanupTimer: null,
      socketClients: new Map([[socketId, tvClient]]),
      state,
    };

    this.syncClientsList(room);
    this.rooms.set(roomCode, room);
    this.socketToRoom.set(socketId, roomCode);

    return { room, clientId: resolvedClientId, hostToken };
  }

  reclaimRoom(
    socketId: string,
    roomCodeRaw: string,
    hostToken?: string,
    deviceName?: string,
    clientId?: string,
  ): Result<{ room: ManagedRoom; clientId: string; hostToken: string }> {
    const roomCode = roomCodeRaw.trim();
    if (!ROOM_CODE_REGEX.test(roomCode)) {
      return {
        ok: false,
        error: {
          code: 'INVALID_ROOM_CODE',
          message: 'Mã phòng phải gồm đúng 6 chữ số.',
        },
      };
    }

    const room = this.rooms.get(roomCode);
    if (!room) {
      return {
        ok: false,
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Mã phòng cũ đã hết hạn hoặc không còn tồn tại.',
        },
      };
    }

    if (
      room.disconnectedAt !== null &&
      Date.now() - room.disconnectedAt > this.reclaimWindowMs
    ) {
      this.destroyRoom(roomCode);
      return {
        ok: false,
        error: {
          code: 'ROOM_EXPIRED',
          message: 'Phòng đã quá thời gian 10 phút giữ kết nối.',
        },
      };
    }

    // Kiểm tra quyền reclaim: nếu có hostToken phải khớp; nếu TV đang online từ socket khác bắt buộc phải có hostToken khớp
    if (hostToken && hostToken !== room.hostToken) {
      return {
        ok: false,
        error: {
          code: 'INVALID_HOST_TOKEN',
          message: 'Mã xác thực TV không hợp lệ.',
        },
      };
    }
    if (!hostToken && room.tvSocketId !== null && room.tvSocketId !== socketId) {
      return {
        ok: false,
        error: {
          code: 'INVALID_HOST_TOKEN',
          message: 'Phòng này đang được TV khác sử dụng.',
        },
      };
    }

    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }

    // Xóa socket TV cũ nếu còn trong map
    if (room.tvSocketId && room.tvSocketId !== socketId) {
      room.socketClients.delete(room.tvSocketId);
      this.socketToRoom.delete(room.tvSocketId);
    }

    const resolvedClientId = clientId?.trim() || room.tvClientId;
    const resolvedName = deviceName?.trim() || room.tvDeviceName;
    const now = Date.now();

    room.tvSocketId = socketId;
    room.tvClientId = resolvedClientId;
    room.tvDeviceName = resolvedName;
    room.disconnectedAt = null;
    room.state.hostClientId = resolvedClientId;
    room.state.isHostOnline = true;

    room.socketClients.set(socketId, {
      clientId: resolvedClientId,
      role: 'tv',
      name: resolvedName,
      connectedAt: now,
    });

    this.socketToRoom.set(socketId, roomCode);
    this.syncClientsList(room);

    return {
      ok: true,
      data: { room, clientId: resolvedClientId, hostToken: room.hostToken },
    };
  }

  joinRoom(
    socketId: string,
    roomCodeRaw: string,
    clientName?: string,
    clientId?: string,
  ): Result<{ room: ManagedRoom; client: ConnectedClient }> {
    const roomCode = roomCodeRaw.trim();
    if (!ROOM_CODE_REGEX.test(roomCode)) {
      return {
        ok: false,
        error: {
          code: 'INVALID_ROOM_CODE',
          message: 'Mã phòng không hợp lệ. Vui lòng nhập đúng 6 chữ số hiển thị trên TV.',
        },
      };
    }

    const room = this.rooms.get(roomCode);
    if (!room) {
      return {
        ok: false,
        error: {
          code: 'ROOM_NOT_FOUND',
          message: `Không tìm thấy phòng ${roomCode}. Vui lòng kiểm tra lại mã trên màn hình TV.`,
        },
      };
    }

    this.detachSocketFromCurrentRoom(socketId);

    const mobileCount = Array.from(room.socketClients.values()).filter(
      (c) => c.role === 'mobile',
    ).length;
    const resolvedClientId = clientId?.trim() || `mob_${randomUUID().slice(0, 8)}`;
    const resolvedName = clientName?.trim() || `Điện thoại ${mobileCount + 1}`;
    const client: ConnectedClient = {
      clientId: resolvedClientId,
      role: 'mobile',
      name: resolvedName,
      connectedAt: Date.now(),
    };

    room.socketClients.set(socketId, client);
    this.socketToRoom.set(socketId, roomCode);
    this.syncClientsList(room);

    return { ok: true, data: { room, client } };
  }

  applyQueueCommand(
    socketId: string,
    payload: QueueCommandPayload,
  ): Result<RoomActionOutcome> {
    const room = this.rooms.get(payload.roomCode.trim());
    if (!room) {
      return {
        ok: false,
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Phòng không tồn tại hoặc đã đóng.',
        },
      };
    }

    const sender = room.socketClients.get(socketId);
    const actorName = sender?.name || 'Thành viên';
    const actorClientId = sender?.clientId || socketId;
    const now = Date.now();

    switch (payload.action) {
      case 'add': {
        if (!payload.song?.videoId || !payload.song?.title) {
          return {
            ok: false,
            error: {
              code: 'INVALID_PAYLOAD',
              message: 'Thông tin bài hát không hợp lệ.',
            },
          };
        }

        const item: QueueItem = {
          queueId: `q_${randomUUID().slice(0, 10)}`,
          song: payload.song,
          addedBy: payload.addedBy?.trim() || actorName,
          addedByClientId: actorClientId,
          addedAt: now,
          priority: Boolean(payload.priority),
        };

        // Nếu TV chưa phát bài nào -> phát luôn bài đầu tiên
        if (!room.state.player.currentItem) {
          room.state.player = {
            ...room.state.player,
            currentItem: item,
            status: 'playing',
            currentTime: 0,
            duration: 0,
            updatedAt: now,
          };
          room.state.updatedAt = now;
          return {
            ok: true,
            data: {
              room,
              reason: 'track_changed',
              actorName: item.addedBy,
              item,
              toast: makeToast(`Đang phát: ${item.song.title}`, 'success'),
            },
          };
        }

        if (item.priority) {
          room.state.queue.unshift(item);
        } else {
          room.state.queue.push(item);
        }
        room.state.updatedAt = now;

        return {
          ok: true,
          data: {
            room,
            reason: 'queue_added',
            actorName: item.addedBy,
            item,
            toast: makeToast(
              item.priority
                ? `Đã ưu tiên: ${item.song.title}`
                : `Đã thêm: ${item.song.title}`,
              item.priority ? 'priority' : 'success',
            ),
          },
        };
      }

      case 'prioritize': {
        const idx = room.state.queue.findIndex(
          (entry) => entry.queueId === payload.queueId,
        );
        if (idx === -1) {
          return {
            ok: false,
            error: {
              code: 'QUEUE_ITEM_NOT_FOUND',
              message: 'Không tìm thấy bài hát trong hàng chờ.',
            },
          };
        }

        const [target] = room.state.queue.splice(idx, 1);
        if (!target) {
          return {
            ok: false,
            error: {
              code: 'QUEUE_ITEM_NOT_FOUND',
              message: 'Không tìm thấy bài hát trong hàng chờ.',
            },
          };
        }
        target.priority = true;
        room.state.queue.unshift(target);
        room.state.updatedAt = now;

        return {
          ok: true,
          data: {
            room,
            reason: 'queue_prioritized',
            actorName,
            item: target,
            toast: makeToast(`Đã đẩy ưu tiên: ${target.song.title}`, 'priority'),
          },
        };
      }

      case 'play_now': {
        const idx = room.state.queue.findIndex(
          (entry) => entry.queueId === payload.queueId,
        );
        if (idx === -1) {
          return {
            ok: false,
            error: {
              code: 'QUEUE_ITEM_NOT_FOUND',
              message: 'Không tìm thấy bài hát trong hàng chờ.',
            },
          };
        }

        const [target] = room.state.queue.splice(idx, 1);
        if (!target) {
          return {
            ok: false,
            error: {
              code: 'QUEUE_ITEM_NOT_FOUND',
              message: 'Không tìm thấy bài hát trong hàng chờ.',
            },
          };
        }

        if (room.state.player.currentItem) {
          room.state.history.unshift(room.state.player.currentItem);
          if (room.state.history.length > 50) {
            room.state.history.length = 50;
          }
        }

        room.state.player = {
          ...room.state.player,
          currentItem: target,
          status: 'playing',
          currentTime: 0,
          duration: 0,
          updatedAt: now,
        };
        room.state.updatedAt = now;

        return {
          ok: true,
          data: {
            room,
            reason: 'track_changed',
            actorName,
            item: target,
            toast: makeToast(`Đang phát ngay: ${target.song.title}`, 'success'),
          },
        };
      }

      case 'remove': {
        const idx = room.state.queue.findIndex(
          (entry) => entry.queueId === payload.queueId,
        );
        if (idx === -1) {
          return {
            ok: false,
            error: {
              code: 'QUEUE_ITEM_NOT_FOUND',
              message: 'Bài hát không còn trong danh sách chờ.',
            },
          };
        }

        const [removed] = room.state.queue.splice(idx, 1);
        room.state.updatedAt = now;

        return {
          ok: true,
          data: {
            room,
            reason: 'queue_removed',
            actorName,
            item: removed,
            toast: removed
              ? makeToast(`Đã xóa: ${removed.song.title}`, 'info')
              : undefined,
          },
        };
      }

      case 'move': {
        const idx = room.state.queue.findIndex(
          (entry) => entry.queueId === payload.queueId,
        );
        if (idx === -1) {
          return {
            ok: false,
            error: {
              code: 'QUEUE_ITEM_NOT_FOUND',
              message: 'Không tìm thấy bài hát để thay đổi vị trí.',
            },
          };
        }
        const [moved] = room.state.queue.splice(idx, 1);
        if (moved) {
          const clampedIndex = Math.max(
            0,
            Math.min(room.state.queue.length, Math.floor(payload.toIndex)),
          );
          room.state.queue.splice(clampedIndex, 0, moved);
        }
        room.state.updatedAt = now;
        return {
          ok: true,
          data: {
            room,
            reason: 'queue_moved',
            actorName,
            item: moved,
          },
        };
      }

      case 'clear': {
        room.state.queue = [];
        room.state.updatedAt = now;
        return {
          ok: true,
          data: {
            room,
            reason: 'queue_cleared',
            actorName,
            toast: makeToast('Đã xóa toàn bộ danh sách chờ.', 'info'),
          },
        };
      }
    }
  }

  applyControlCommand(
    socketId: string,
    payload: ControlCommandPayload,
  ): Result<RoomActionOutcome> {
    const room = this.rooms.get(payload.roomCode.trim());
    if (!room) {
      return {
        ok: false,
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Phòng không tồn tại hoặc đã đóng.',
        },
      };
    }

    const sender = room.socketClients.get(socketId);
    const actorName = sender?.name || 'Thành viên';
    const now = Date.now();
    const player = room.state.player;

    switch (payload.action) {
      case 'play':
        player.status = player.currentItem ? 'playing' : 'idle';
        break;

      case 'pause':
        player.status = player.currentItem ? 'paused' : 'idle';
        break;

      case 'toggle_play':
        if (player.currentItem) {
          player.status = player.status === 'playing' ? 'paused' : 'playing';
        }
        break;

      case 'replay':
        if (player.currentItem) {
          player.currentTime = 0;
          player.status = 'playing';
        }
        break;

      case 'next': {
        if (player.currentItem) {
          room.state.history.unshift(player.currentItem);
          if (room.state.history.length > 50) {
            room.state.history.length = 50;
          }
        }
        const nextItem = room.state.queue.shift() ?? null;
        player.currentItem = nextItem;
        player.currentTime = 0;
        player.duration = 0;
        player.status = nextItem ? 'playing' : 'idle';
        player.updatedAt = now;
        room.state.updatedAt = now;
        return {
          ok: true,
          data: {
            room,
            reason: 'track_changed',
            actorName,
            toast: nextItem
              ? makeToast(`Chuyển sang: ${nextItem.song.title}`, 'info')
              : makeToast('Đã hết bài trong danh sách chờ.', 'info'),
          },
        };
      }

      case 'seek':
        player.currentTime = Math.max(0, payload.timeSeconds);
        break;

      case 'vol_up':
        player.volume = clampVolume(player.volume + (payload.step ?? 10));
        player.isMuted = false;
        break;

      case 'vol_down':
        player.volume = clampVolume(player.volume - (payload.step ?? 10));
        break;

      case 'vol_set':
      case 'volume':
        player.volume = clampVolume(payload.volume);
        if (player.volume > 0) {
          player.isMuted = false;
        }
        break;

      case 'mute':
        player.isMuted = payload.isMuted;
        break;

      case 'toggle_fullscreen':
        player.isFullscreen =
          typeof payload.isFullscreen === 'boolean'
            ? payload.isFullscreen
            : !player.isFullscreen;
        break;

      case 'sync_player':
        player.status = payload.status;
        player.currentTime = Math.max(0, payload.currentTime);
        player.duration = Math.max(0, payload.duration);
        player.errorMessage = payload.errorMessage;
        break;
    }

    player.updatedAt = now;
    room.state.updatedAt = now;

    return {
      ok: true,
      data: {
        room,
        reason: 'playback_updated',
        actorName,
      },
    };
  }

  applyTvStateSync(
    socketId: string,
    payload: TvStateSyncEmitPayload,
  ): Result<RoomActionOutcome> {
    const room = this.rooms.get(payload.roomCode.trim());
    if (!room) {
      return {
        ok: false,
        error: {
          code: 'ROOM_NOT_FOUND',
          message: 'Phòng không tồn tại.',
        },
      };
    }

    if (room.tvSocketId !== socketId) {
      return {
        ok: false,
        error: {
          code: 'UNAUTHORIZED_ACTION',
          message: 'Chỉ thiết bị TV chủ phòng mới có quyền đồng bộ state:sync.',
        },
      };
    }

    const now = Date.now();
    if (payload.state.player) {
      room.state.player = {
        ...room.state.player,
        ...payload.state.player,
        updatedAt: now,
      };
    }
    if (Array.isArray(payload.state.queue)) {
      room.state.queue = payload.state.queue;
    }
    if (Array.isArray(payload.state.history)) {
      room.state.history = payload.state.history;
    }
    room.state.updatedAt = now;

    return {
      ok: true,
      data: {
        room,
        reason: payload.reason ?? 'tv_sync',
        actorName: room.tvDeviceName,
        toast: payload.toast,
      },
    };
  }

  handleDisconnect(socketId: string): {
    room?: ManagedRoom;
    wasTv: boolean;
    clientName?: string;
  } {
    const roomCode = this.socketToRoom.get(socketId);
    if (!roomCode) {
      return { wasTv: false };
    }

    this.socketToRoom.delete(socketId);
    const room = this.rooms.get(roomCode);
    if (!room) {
      return { wasTv: false };
    }

    const client = room.socketClients.get(socketId);
    room.socketClients.delete(socketId);

    const wasTv = room.tvSocketId === socketId;
    if (wasTv) {
      room.tvSocketId = null;
      room.disconnectedAt = Date.now();
      room.state.isHostOnline = false;

      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
      }
      room.cleanupTimer = setTimeout(() => {
        this.destroyRoom(roomCode);
      }, this.reclaimWindowMs);
      room.cleanupTimer.unref?.();
    }

    this.syncClientsList(room);
    return { room, wasTv, clientName: client?.name };
  }

  private detachSocketFromCurrentRoom(socketId: string): void {
    const existingCode = this.socketToRoom.get(socketId);
    if (!existingCode) return;

    const existingRoom = this.rooms.get(existingCode);
    if (existingRoom) {
      existingRoom.socketClients.delete(socketId);
      if (existingRoom.tvSocketId === socketId) {
        existingRoom.tvSocketId = null;
        existingRoom.state.isHostOnline = false;
      }
      this.syncClientsList(existingRoom);
    }
    this.socketToRoom.delete(socketId);
  }

  private destroyRoom(roomCode: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    if (room.cleanupTimer) {
      clearTimeout(room.cleanupTimer);
      room.cleanupTimer = null;
    }
    for (const sockId of room.socketClients.keys()) {
      this.socketToRoom.delete(sockId);
    }
    this.rooms.delete(roomCode);
    console.info(`[SingDat Room] Đã dọn phòng hết hạn: ${roomCode}`);
  }

  dispose(): void {
    for (const room of this.rooms.values()) {
      if (room.cleanupTimer) {
        clearTimeout(room.cleanupTimer);
      }
    }
    this.rooms.clear();
    this.socketToRoom.clear();
  }
}
