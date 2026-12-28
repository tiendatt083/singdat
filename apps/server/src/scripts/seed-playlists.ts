import {
  isCategory,
  normalizeVietnamese,
  type Category,
} from '@singdat/shared';
import { env } from '../config/env.js';
import { createDatabaseAdapter, type SongUpsertInput } from '../db/index.js';

interface PlaylistTarget {
  playlistId: string;
  category: Category;
}

interface YouTubePlaylistItem {
  snippet?: {
    title?: string;
    channelTitle?: string;
    videoOwnerChannelTitle?: string;
    resourceId?: {
      videoId?: string;
    };
    thumbnails?: {
      high?: { url?: string };
      medium?: { url?: string };
      default?: { url?: string };
    };
  };
  contentDetails?: {
    videoId?: string;
  };
}

interface YouTubePlaylistResponse {
  nextPageToken?: string;
  items?: YouTubePlaylistItem[];
  error?: {
    code?: number;
    message?: string;
  };
}

function parseTargetsFromArgsAndEnv(): PlaylistTarget[] {
  const targets: PlaylistTarget[] = [];
  const args = process.argv.slice(2);

  let defaultCategory: Category = 'karaoke';
  for (const arg of args) {
    if (arg.startsWith('--category=')) {
      const cat = arg.slice('--category='.length).trim();
      if (isCategory(cat)) {
        defaultCategory = cat;
      }
    }
  }

  for (const arg of args) {
    if (arg.startsWith('--playlist=')) {
      const raw = arg.slice('--playlist='.length).trim();
      const [playlistId, catPart] = raw.split(':');
      if (playlistId) {
        const category = catPart && isCategory(catPart) ? catPart : defaultCategory;
        targets.push({ playlistId: playlistId.trim(), category });
      }
    } else if (!arg.startsWith('--')) {
      const [playlistId, catPart] = arg.split(':');
      if (playlistId) {
        const category = catPart && isCategory(catPart) ? catPart : defaultCategory;
        targets.push({ playlistId: playlistId.trim(), category });
      }
    }
  }

  if (targets.length === 0 && env.youtubePlaylistIds) {
    const entries = env.youtubePlaylistIds
      .split(',')
      .map((entry) => entry.trim())
      .filter(Boolean);

    for (const entry of entries) {
      const [playlistId, catPart] = entry.split(':');
      if (playlistId) {
        const category = catPart && isCategory(catPart) ? catPart : defaultCategory;
        targets.push({ playlistId: playlistId.trim(), category });
      }
    }
  }

  return targets;
}

async function fetchPlaylistSongs(
  apiKey: string,
  playlistId: string,
  category: Category,
  maxPages: number = 20,
): Promise<SongUpsertInput[]> {
  const songs: SongUpsertInput[] = [];
  let pageToken: string | undefined;
  let pagesFetched = 0;

  while (pagesFetched < maxPages) {
    const url = new URL('https://www.googleapis.com/youtube/v3/playlistItems');
    url.searchParams.set('part', 'snippet,contentDetails');
    url.searchParams.set('playlistId', playlistId);
    url.searchParams.set('maxResults', '50');
    url.searchParams.set('key', apiKey);
    if (pageToken) {
      url.searchParams.set('pageToken', pageToken);
    }

    const response = await fetch(url.toString());
    const data = (await response.json()) as YouTubePlaylistResponse;

    if (!response.ok || data.error) {
      const msg = data.error?.message || `HTTP ${response.status}`;
      throw new Error(`YouTube playlistItems.list thất bại (${playlistId}): ${msg}`);
    }

    for (const item of data.items ?? []) {
      const videoId =
        item.contentDetails?.videoId || item.snippet?.resourceId?.videoId || '';
      const title = item.snippet?.title?.trim() || '';

      if (!videoId || videoId.length !== 11 || !title) continue;
      if (title === 'Deleted video' || title === 'Private video') continue;

      const thumbnail =
        item.snippet?.thumbnails?.high?.url ||
        item.snippet?.thumbnails?.medium?.url ||
        item.snippet?.thumbnails?.default?.url ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      const channel =
        item.snippet?.videoOwnerChannelTitle?.trim() ||
        item.snippet?.channelTitle?.trim() ||
        'YouTube Karaoke';

      songs.push({
        videoId,
        title,
        normalizedTitle: normalizeVietnamese(title),
        thumbnail,
        channel,
        category,
        isFeatured: false,
        source: 'playlist',
      });
    }

    pagesFetched += 1;
    pageToken = data.nextPageToken;
    if (!pageToken) break;
  }

  // Lấy thêm lượt xem thực tế (statistics.viewCount — chỉ tốn 1 quota / 50 video) để xếp hạng bài hot chuẩn YouTube
  for (let i = 0; i < songs.length; i += 50) {
    const batch = songs.slice(i, i + 50);
    const ids = batch.map((s) => s.videoId).join(',');
    try {
      const statsUrl = new URL('https://www.googleapis.com/youtube/v3/videos');
      statsUrl.searchParams.set('part', 'statistics');
      statsUrl.searchParams.set('id', ids);
      statsUrl.searchParams.set('key', apiKey);
      const statsRes = await fetch(statsUrl.toString());
      if (statsRes.ok) {
        const statsData = (await statsRes.json()) as {
          items?: Array<{ id?: string; statistics?: { viewCount?: string } }>;
        };
        const viewsMap = new Map<string, number>();
        for (const item of statsData.items ?? []) {
          if (item.id) {
            viewsMap.set(item.id, Number.parseInt(item.statistics?.viewCount ?? '0', 10) || 0);
          }
        }
        for (const song of batch) {
          song.viewCount = viewsMap.get(song.videoId) ?? 0;
        }
      }
    } catch {
      // Bỏ qua nếu gọi statistics lỗi tạm
    }
  }

  return songs;
}

async function main(): Promise<void> {
  if (!env.youtubeApiKey) {
    console.error(
      '[SingDat Playlist Seed] Thiếu YOUTUBE_API_KEY trong apps/server/.env. Vui lòng thêm key để nạp từ YouTube Playlist (chỉ tốn 1 quota cho 50 video).',
    );
    process.exit(1);
  }

  const targets = parseTargetsFromArgsAndEnv();
  if (targets.length === 0) {
    console.error(
      '[SingDat Playlist Seed] Chưa có Playlist ID. Cách dùng:\n' +
        '  npm run seed:playlists -- PLxxxx:karaoke PLyyyy:remix\n' +
        '  hoặc khai báo YOUTUBE_PLAYLIST_IDS=PLxxxx:karaoke,PLyyyy:vinahouse trong .env',
    );
    process.exit(1);
  }

  const db = createDatabaseAdapter();
  await db.init();

  let totalUpserted = 0;
  try {
    for (const target of targets) {
      console.info(
        `[SingDat Playlist Seed] Đang nạp playlist ${target.playlistId} (thể loại: ${target.category})...`,
      );
      const songs = await fetchPlaylistSongs(
        env.youtubeApiKey,
        target.playlistId,
        target.category,
      );
      const affected = await db.upsertSongs(songs);
      totalUpserted += affected;
      console.info(
        `[SingDat Playlist Seed] -> Lấy được ${songs.length} bài, đã lưu ${affected} bài.`,
      );
    }

    const totalInDb = await db.getSongCount();
    console.info(
      `[SingDat Playlist Seed] Hoàn tất! Tổng nạp mới/cập nhật: ${totalUpserted}. Tổng kho nhạc DB: ${totalInDb} bài.`,
    );
  } finally {
    await db.close();
  }
}

main().catch((err) => {
  console.error('[SingDat Playlist Seed] Lỗi:', err);
  process.exit(1);
});
