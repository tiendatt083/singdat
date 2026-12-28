import { fileURLToPath } from 'node:url';
import { normalizeVietnamese } from '@singdat/shared';
import { createDatabaseAdapter, type DatabaseAdapter } from '../db/index.js';
import { SEED_SONGS } from './seed-data.js';

export async function seedInitialSongs(db: DatabaseAdapter): Promise<number> {
  const inputs = SEED_SONGS.map((song) => ({
    videoId: song.videoId,
    title: song.title,
    normalizedTitle: normalizeVietnamese(song.title),
    thumbnail: song.thumbnail,
    channel: song.channel,
    category: song.category,
    isFeatured: song.isFeatured,
    source: 'seed' as const,
  }));

  return db.upsertSongs(inputs);
}

async function runCli(): Promise<void> {
  const db = createDatabaseAdapter();
  await db.init();
  try {
    const affected = await seedInitialSongs(db);
    const total = await db.getSongCount();
    console.info(
      `[SingDat Seed] Đã nạp ${affected} bài mẫu vào DB (${db.engine}). Tổng số bài hiện có: ${total}.`,
    );
  } finally {
    await db.close();
  }
}

const isDirectExecution =
  process.argv[1] !== undefined &&
  fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectExecution) {
  runCli().catch((err) => {
    console.error('[SingDat Seed] Lỗi khi seed dữ liệu:', err);
    process.exit(1);
  });
}
