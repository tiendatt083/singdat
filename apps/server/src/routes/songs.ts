import { Router } from 'express';
import { isCategory, type Category } from '@singdat/shared';
import type { SearchService } from '../services/search-service.js';

function parseCategory(raw: unknown, fallback: Category = 'karaoke'): Category {
  if (typeof raw === 'string' && isCategory(raw)) {
    return raw;
  }
  return fallback;
}

function parsePositiveInt(raw: unknown, fallback: number): number {
  const num = Number(raw);
  return Number.isFinite(num) && num >= 1 ? Math.floor(num) : fallback;
}

export function createSongsRouter(searchService: SearchService): Router {
  const router = Router();

  /**
   * GET /api/songs/recommended?category=karaoke&page=1&limit=6
   * Trả về danh sách đề xuất từ DB (0 quota), kèm total, totalPages, page.
   */
  router.get('/recommended', async (req, res) => {
    try {
      const category = parseCategory(req.query.category, 'karaoke');
      const page = parsePositiveInt(req.query.page, 1);
      const limit = parsePositiveInt(req.query.limit, 6);

      const data = await searchService.getRecommended(category, page, limit);
      res.json(data);
    } catch (err) {
      console.error('[GET /api/songs/recommended] Lỗi:', err);
      res.status(500).json({
        error: 'Không thể tải danh sách bài hát đề xuất.',
      });
    }
  });

  /**
   * GET /api/songs/suggestions?q=...&category=...
   * Gợi ý tên bài hát / từ khóa tìm kiếm tức thì (0 quota YouTube API).
   */
  router.get('/suggestions', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const category = parseCategory(req.query.category, 'karaoke');
      const data = await searchService.getSuggestions(q, category);
      res.json(data);
    } catch (err) {
      console.error('[GET /api/songs/suggestions] Lỗi:', err);
      res.status(500).json({
        error: 'Không thể tải danh sách gợi ý tìm kiếm.',
      });
    }
  });

  /**
   * GET /api/songs/search?q=...&category=...&page=1&limit=6
   * Tầng 1 (0 quota, < 50ms): Tìm trực tiếp trong DB nội bộ không dấu.
   */
  router.get('/search', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const category = parseCategory(req.query.category, 'all');
      const page = parsePositiveInt(req.query.page, 1);
      const limit = parsePositiveInt(req.query.limit, 6);

      const data = await searchService.searchLocal(q, category, page, limit);
      res.json(data);
    } catch (err) {
      console.error('[GET /api/songs/search] Lỗi:', err);
      res.status(500).json({
        error: 'Không thể tìm kiếm bài hát trong kho nội bộ.',
      });
    }
  });

  /**
   * GET /api/songs/search-youtube?q=...&category=...&page=1&limit=6
   * Tầng 2 (Read-through Cache 14 ngày + YouTube API v3 + fallback yt-search).
   */
  router.get('/search-youtube', async (req, res) => {
    try {
      const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
      if (!q) {
        res.status(400).json({
          error: 'Vui lòng nhập từ khóa tìm kiếm (tham số q).',
        });
        return;
      }

      const category = parseCategory(req.query.category, 'karaoke');
      const page = parsePositiveInt(req.query.page, 1);
      const limit = parsePositiveInt(req.query.limit, 6);

      const data = await searchService.searchYoutube(q, category, page, limit);
      res.json(data);
    } catch (err) {
      console.error('[GET /api/songs/search-youtube] Lỗi:', err);
      res.status(502).json({
        error: 'Không thể tìm kiếm mở rộng từ YouTube lúc này. Vui lòng thử lại.',
      });
    }
  });

  return router;
}
