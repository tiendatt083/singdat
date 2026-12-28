import type { Server, Socket } from 'socket.io';
import {
  SOCKET_EVENTS,
  type ClientToServerEvents,
  type ServerToClientEvents,
  type StateSyncPayload,
} from '@singdat/shared';
import type { ManagedRoom, RoomManager } from './room-manager.js';

type SingDatServer = Server<ClientToServerEvents, ServerToClientEvents>;
type SingDatSocket = Socket<ClientToServerEvents, ServerToClientEvents>;

function buildSyncPayload(
  room: ManagedRoom,
  reason: StateSyncPayload['reason'],
  actorName?: string,
  toast?: StateSyncPayload['toast'],
): StateSyncPayload {
  return {
    state: room.state,
    reason,
    actorName,
    toast,
    serverTime: Date.now(),
  };
}

export function registerSocketHandlers(
  io: SingDatServer,
  roomManager: RoomManager,
): void {
  io.on('connection', (socket: SingDatSocket) => {
    console.info(`[SingDat Socket] Kết nối mới: ${socket.id}`);

    // 1. TV tạo phòng 6 chữ số duy nhất
    socket.on(SOCKET_EVENTS.ROOM_CREATE, (payload, ack) => {
      try {
        const previousRoom = roomManager.getRoomCodeForSocket(socket.id);
        if (previousRoom) {
          void socket.leave(previousRoom);
        }

        const { room, clientId, hostToken } = roomManager.createRoom(
          socket.id,
          payload?.deviceName,
          payload?.clientId,
        );

        void socket.join(room.roomCode);
        console.info(
          `[SingDat Room] TV tạo phòng ${room.roomCode} (socket=${socket.id})`,
        );

        ack?.({
          ok: true,
          data: {
            roomCode: room.roomCode,
            hostToken,
            clientId,
            state: room.state,
          },
        });
      } catch (err) {
        console.error('[room:create] Lỗi:', err);
        ack?.({
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Không thể tạo phòng karaoke lúc này.',
          },
        });
      }
    });

    // 2. TV lấy lại mã phòng cũ trong vòng 10 phút sau khi rớt mạng
    socket.on(SOCKET_EVENTS.ROOM_RECLAIM, (payload, ack) => {
      try {
        const result = roomManager.reclaimRoom(
          socket.id,
          payload?.roomCode ?? '',
          payload?.hostToken,
          payload?.deviceName,
          payload?.clientId,
        );

        if (!result.ok) {
          ack?.(result);
          return;
        }

        const { room, clientId, hostToken } = result.data;
        void socket.join(room.roomCode);
        console.info(
          `[SingDat Room] TV reclaim thành công phòng ${room.roomCode} (socket=${socket.id})`,
        );

        ack?.({
          ok: true,
          data: {
            roomCode: room.roomCode,
            hostToken,
            clientId,
            state: room.state,
          },
        });

        socket.to(room.roomCode).emit(
          SOCKET_EVENTS.STATE_SYNC,
          buildSyncPayload(room, 'room_reclaimed', room.tvDeviceName),
        );
      } catch (err) {
        console.error('[room:reclaim] Lỗi:', err);
        ack?.({
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Không thể khôi phục phòng karaoke cũ.',
          },
        });
      }
    });

    // 3. Điện thoại tham gia phòng bằng mã 6 chữ số
    socket.on(SOCKET_EVENTS.ROOM_JOIN, (payload, ack) => {
      try {
        const result = roomManager.joinRoom(
          socket.id,
          payload?.roomCode ?? '',
          payload?.clientName,
          payload?.clientId,
        );

        if (!result.ok) {
          ack?.(result);
          return;
        }

        const { room, client } = result.data;
        void socket.join(room.roomCode);
        console.info(
          `[SingDat Room] ${client.name} đã vào phòng ${room.roomCode} (tổng ${room.state.clients.length} thiết bị)`,
        );

        ack?.({
          ok: true,
          data: {
            roomCode: room.roomCode,
            clientId: client.clientId,
            state: room.state,
          },
        });

        io.to(room.roomCode).emit(
          SOCKET_EVENTS.STATE_SYNC,
          buildSyncPayload(room, 'client_joined', client.name),
        );
      } catch (err) {
        console.error('[room:join] Lỗi:', err);
        ack?.({
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Không thể tham gia phòng lúc này.',
          },
        });
      }
    });

    // 4. Lệnh hàng đợi (add, prioritize, remove, move, clear)
    socket.on(SOCKET_EVENTS.CMD_QUEUE, (payload, ack) => {
      try {
        const result = roomManager.applyQueueCommand(socket.id, payload);
        if (!result.ok) {
          ack?.(result);
          return;
        }

        const { room, reason, actorName, toast, item } = result.data;
        const sender = room.socketClients.get(socket.id);

        // Chuyển tiếp lệnh từ Điện thoại sang TV (kèm đúng queueId của Server để 3 bên khớp 100%)
        if (room.tvSocketId && room.tvSocketId !== socket.id) {
          io.to(room.tvSocketId).emit(SOCKET_EVENTS.CMD_QUEUE, {
            ...payload,
            ...(payload.action === 'add' && item?.queueId
              ? { queueId: item.queueId }
              : {}),
            fromClientId: sender?.clientId ?? socket.id,
            fromClientName: sender?.name ?? 'Điện thoại',
          });
        }

        io.to(room.roomCode).emit(
          SOCKET_EVENTS.STATE_SYNC,
          buildSyncPayload(room, reason, actorName, toast),
        );

        ack?.({
          ok: true,
          data: {
            item,
            queueLength: room.state.queue.length,
          },
        });
      } catch (err) {
        console.error('[cmd:queue] Lỗi:', err);
        ack?.({
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Không thể xử lý yêu cầu hàng đợi.',
          },
        });
      }
    });

    // 5. Lệnh điều khiển trình phát (play, pause, toggle_play, replay, next, vol_up, vol_down, vol_set, toggle_fullscreen...)
    socket.on(SOCKET_EVENTS.CMD_CONTROL, (payload, ack) => {
      try {
        const result = roomManager.applyControlCommand(socket.id, payload);
        if (!result.ok) {
          ack?.(result);
          return;
        }

        const { room, reason, actorName, toast } = result.data;
        const sender = room.socketClients.get(socket.id);

        // Chuyển tiếp lệnh điều khiển từ Điện thoại sang TV
        if (room.tvSocketId && room.tvSocketId !== socket.id) {
          io.to(room.tvSocketId).emit(SOCKET_EVENTS.CMD_CONTROL, {
            ...payload,
            fromClientId: sender?.clientId ?? socket.id,
            fromClientName: sender?.name ?? 'Điện thoại',
          });
        }

        io.to(room.roomCode).emit(
          SOCKET_EVENTS.STATE_SYNC,
          buildSyncPayload(room, reason, actorName, toast),
        );

        ack?.({ ok: true });
      } catch (err) {
        console.error('[cmd:control] Lỗi:', err);
        ack?.({
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Không thể thực hiện lệnh điều khiển TV.',
          },
        });
      }
    });

    // 6. TV đẩy state:sync -> lưu RAM và broadcast ra tất cả điện thoại trong phòng
    socket.on(SOCKET_EVENTS.STATE_SYNC, (payload, ack) => {
      try {
        const result = roomManager.applyTvStateSync(socket.id, payload);
        if (!result.ok) {
          ack?.(result);
          return;
        }

        const { room, reason, actorName, toast } = result.data;
        socket.to(room.roomCode).emit(
          SOCKET_EVENTS.STATE_SYNC,
          buildSyncPayload(room, reason, actorName, toast),
        );

        ack?.({ ok: true });
      } catch (err) {
        console.error('[state:sync] Lỗi:', err);
        ack?.({
          ok: false,
          error: {
            code: 'INTERNAL_ERROR',
            message: 'Không thể đồng bộ trạng thái phòng.',
          },
        });
      }
    });

    // 7. Ngắt kết nối
    socket.on('disconnect', (reason) => {
      const { room, wasTv, clientName } = roomManager.handleDisconnect(socket.id);
      if (room) {
        const syncReason = wasTv ? 'host_status_changed' : 'client_left';
        io.to(room.roomCode).emit(
          SOCKET_EVENTS.STATE_SYNC,
          buildSyncPayload(room, syncReason, clientName),
        );
      }
      console.info(
        `[SingDat Socket] Ngắt kết nối: ${socket.id} (${reason})`,
      );
    });
  });
}
