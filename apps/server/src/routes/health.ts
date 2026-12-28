import { Router } from 'express';
import { CATEGORY_IDS, SOCKET_EVENTS } from '@singdat/shared';
import type { DatabaseAdapter } from '../db/index.js';
import type { RoomManager } from '../socket/room-manager.js';

export function createHealthRouter(
  db: DatabaseAdapter,
  roomManager: RoomManager,
): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    try {
      const songCount = await db.getSongCount();
      res.json({
        ok: true,
        service: 'singdat-server',
        dbEngine: db.engine,
        songCount,
        activeRooms: roomManager.getActiveRoomCount(),
        categories: CATEGORY_IDS,
        events: Object.values(SOCKET_EVENTS),
        uptimeSeconds: Math.floor(process.uptime()),
        timestamp: Date.now(),
      });
    } catch (err) {
      console.error('[GET /api/health] Lỗi:', err);
      res.status(500).json({
        ok: false,
        error: 'Server không thể truy cập cơ sở dữ liệu.',
      });
    }
  });

  return router;
}
