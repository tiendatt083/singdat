import { createServer } from 'node:http';
import cors from 'cors';
import express from 'express';
import { Server } from 'socket.io';
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from '@singdat/shared';
import { createCorsOptions } from './config/cors.js';
import { env } from './config/env.js';
import { createDatabaseAdapter } from './db/index.js';
import { createHealthRouter } from './routes/health.js';
import { createSongsRouter } from './routes/songs.js';
import { seedInitialSongs } from './seed/seed-db.js';
import { SearchService } from './services/search-service.js';
import { registerSocketHandlers } from './socket/register-handlers.js';
import { RoomManager } from './socket/room-manager.js';

async function bootstrap(): Promise<void> {
  const db = createDatabaseAdapter();
  await db.init();

  // Tự động nạp 60+ bài hát mẫu nếu DB trống (chạy ngay lần đầu không cần thao tác thêm)
  const existingSongs = await db.getSongCount();
  if (existingSongs === 0) {
    const seeded = await seedInitialSongs(db);
    console.info(
      `[SingDat Server] DB đang trống -> Tự động seed ${seeded} bài karaoke Việt Nam.`,
    );
  }

  const searchService = new SearchService(db);
  const roomManager = new RoomManager(env.roomReclaimWindowMinutes);

  const app = express();
  app.use(cors(createCorsOptions(env.corsOrigin, ['GET', 'POST', 'OPTIONS'])));
  app.use(express.json());

  const healthRouter = createHealthRouter(db, roomManager);
  app.use('/api/health', healthRouter);
  app.use('/health', healthRouter);
  app.use('/api/songs', createSongsRouter(searchService));

  const httpServer = createServer(app);
  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: createCorsOptions(env.corsOrigin, ['GET', 'POST']),
  });

  registerSocketHandlers(io, roomManager);

  httpServer.listen(env.port, () => {
    console.info(
      `[SingDat Server] Sẵn sàng tại http://localhost:${env.port} (DB: ${db.engine})`,
    );
  });

  const shutdown = async () => {
    console.info('[SingDat Server] Đang dừng server...');
    roomManager.dispose();
    io.close();
    httpServer.close();
    await db.close();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());
}

bootstrap().catch((err) => {
  console.error('[SingDat Server] Lỗi khởi động:', err);
  process.exit(1);
});
