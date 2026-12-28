import type { Category, Song } from '@singdat/shared';
import { normalizeVietnamese } from '@singdat/shared';
import { isValidSongForCategory } from '../services/karaoke-filter.js';

/**
 * Khoảng cách Levenshtein rút gọn (chính xác khi <= 1) — chỉ áp dụng cho từ dài >= 5 ký tự
 * để tránh nhầm lẫn giữa các âm tiết tiếng Việt ngắn (VD: "chan" vs "phan"/"nhan").
 */
function isWithinEditDistanceOne(a: string, b: string): boolean {
  const lenDiff = Math.abs(a.length - b.length);
  if (lenDiff > 1) return false;
  if (a === b) return true;

  let i = 0;
  let j = 0;
  let edits = 0;

  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i += 1;
      j += 1;
    } else {
      edits += 1;
      if (edits > 1) return false;
      if (a.length > b.length) {
        i += 1;
      } else if (b.length > a.length) {
        j += 1;
      } else {
        i += 1;
        j += 1;
      }
    }
  }

  if (i < a.length || j < b.length) {
    edits += 1;
  }

  return edits <= 1;
}

/**
 * Kiểm tra từ khóa có khớp nguyên từ hoặc tiền tố từ trong danh sách âm tiết hay không.
 */
function matchTokenInWords(
  words: readonly string[],
  token: string,
  isLastToken: boolean,
): 'exact_word' | 'prefix' | 'fuzzy' | 'none' {
  for (const word of words) {
    if (word === token) return 'exact_word';
  }

  // Cho phép khớp tiền tố khi đang gõ dở (đặc biệt ở từ cuối hoặc từ dài >= 3)
  if (isLastToken || token.length >= 3) {
    for (const word of words) {
      if (word.startsWith(token)) return 'prefix';
    }
  }

  // Chấp nhận gõ lệch 1 ký tự với từ dài >= 5 ký tự
  if (token.length >= 5) {
    for (const word of words) {
      if (word.length >= 4 && isWithinEditDistanceOne(word, token)) {
        return 'fuzzy';
      }
    }
  }

  return 'none';
}

/**
 * Chấm điểm độ liên quan của bài hát với truy vấn đã chuẩn hóa không dấu.
 * Trả về 0 nếu không khớp.
 */
export function scoreSongMatch(
  song: Song,
  normalizedQuery: string,
  tokens: readonly string[],
): number {
  if (!normalizedQuery || tokens.length === 0) {
    return song.isFeatured ? 10 : 1;
  }

  const title = song.normalizedTitle;
  const channel = normalizeVietnamese(song.channel);
  const titleWords = title.split(' ').filter(Boolean);
  const channelWords = channel.split(' ').filter(Boolean);

  let score = 0;

  // 1. Ưu tiên cao nhất: khớp nguyên cụm từ (ranh giới từ) hoặc viết liền không dấu cách (VD: "matnai" -> "mat nai")
  const paddedTitle = ` ${title} `;
  const paddedQuery = ` ${normalizedQuery} `;
  const compactTitle = title.replace(/\s+/g, '');
  const compactQuery = normalizedQuery.replace(/\s+/g, '');

  if (title.startsWith(normalizedQuery)) {
    score += 120;
  } else if (paddedTitle.includes(paddedQuery)) {
    score += 110;
  } else if (normalizedQuery.length >= 4 && title.includes(normalizedQuery)) {
    score += 80;
  } else if (compactQuery.length >= 4 && compactTitle.includes(compactQuery)) {
    score += 95;
  } else if (normalizedQuery.length >= 4 && channel.includes(normalizedQuery)) {
    score += 45;
  }

  // 2. Khớp từng từ khóa theo ranh giới âm tiết tiếng Việt
  let exactHits = 0;
  let prefixHits = 0;
  let fuzzyHits = 0;

  for (let idx = 0; idx < tokens.length; idx += 1) {
    const token = tokens[idx];
    if (!token) continue;
    const isLast = idx === tokens.length - 1;

    const titleMatch = matchTokenInWords(titleWords, token, isLast);
    if (titleMatch === 'exact_word') {
      exactHits += 1;
      continue;
    }
    if (titleMatch === 'prefix') {
      prefixHits += 1;
      continue;
    }
    if (titleMatch === 'fuzzy') {
      fuzzyHits += 1;
      continue;
    }

    const channelMatch = matchTokenInWords(channelWords, token, isLast);
    if (channelMatch === 'exact_word') {
      exactHits += 0.7;
    } else if (channelMatch === 'prefix') {
      prefixHits += 0.5;
    }
  }

  const matchedCount = exactHits + prefixHits + fuzzyHits;
  if (score === 0) {
    // Với truy vấn ngắn (1–2 từ) yêu cầu khớp đủ; từ 3 từ trở lên cho phép thiếu tối đa 1 từ
    const minRequired = tokens.length <= 2 ? tokens.length : tokens.length - 1;
    if (matchedCount < minRequired) {
      return 0;
    }
  }

  score += Math.round(exactHits * 30 + prefixHits * 18 + fuzzyHits * 10);

  if (exactHits >= tokens.length) {
    score += 40;
  }

  if (song.isFeatured) {
    score += 6;
  }

  return score;
}

export function rankAndPaginateSongs(
  candidates: readonly Song[],
  normalizedQuery: string,
  tokens: readonly string[],
  page: number,
  limit: number,
  category: Category = 'all',
): { items: Song[]; total: number } {
  const scored: Array<{ song: Song; score: number }> = [];

  for (const song of candidates) {
    if (
      !isValidSongForCategory({
        title: song.title,
        channel: song.channel,
        category,
      })
    ) {
      continue;
    }

    const score = scoreSongMatch(song, normalizedQuery, tokens);
    if (score > 0) {
      // Cộng điểm phổ biến theo thang log10(viewCount) để video nhiều triệu / trăm nghìn view luôn đứng đầu như YouTube
      const views = Math.max(0, song.viewCount ?? 0);
      const popularityBoost = views > 0 ? Math.round(Math.log10(views + 1) * 24) : 0;
      const karaokeBonus =
        category === 'karaoke' && song.normalizedTitle.includes('karaoke')
          ? 15
          : 0;
      scored.push({ song, score: score + popularityBoost + karaokeBonus });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const viewDiff = (b.song.viewCount ?? 0) - (a.song.viewCount ?? 0);
    if (viewDiff !== 0) return viewDiff;
    if (a.song.isFeatured !== b.song.isFeatured) {
      return a.song.isFeatured ? -1 : 1;
    }
    return a.song.title.localeCompare(b.song.title, 'vi');
  });

  const total = scored.length;
  const offset = (page - 1) * limit;
  const items = scored.slice(offset, offset + limit).map((entry) => entry.song);

  return { items, total };
}
