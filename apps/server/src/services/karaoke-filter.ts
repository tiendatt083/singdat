import { normalizeVietnamese, type Category } from '@singdat/shared';

const MIN_KARAOKE_DURATION_SECONDS = 90;
const MIN_ALL_DURATION_SECONDS = 45;

/**
 * Các từ khóa khẳng định video là beat / karaoke thật (kiểm tra trên tiêu đề ĐÃ BỎ #hashtag).
 */
const KARAOKE_TITLE_KEYWORDS = [
  'karaoke',
  'kara',
  'beat goc',
  'beat chuan',
  'beat hay',
  'beat karaoke',
  'full beat',
  'nhac beat',
  'nhac song',
  'tone nam',
  'tone nu',
  'ha tone',
  'nang tone',
  'song ca',
  'instrumental',
  'off vocal',
  'ktv',
];

const KARAOKE_CHANNEL_KEYWORDS = [
  'karaoke',
  'ktv',
  'beat',
  'organ',
  'keyboard',
  'nhac song',
];

/**
 * Các từ khóa cho thấy đây là video có giọng hát gốc / biểu diễn live / lyrics / Shorts rác
 * (KHÔNG phải bản karaoke để hát).
 */
const VOCAL_OR_SPAM_KEYWORDS = [
  'official mv',
  'official music video',
  'mv official',
  'music video',
  'lyric video',
  'lyrics video',
  'lyrics',
  'lyric',
  'live at',
  'live stage',
  'live concert',
  'live session',
  'live performance',
  'fancam',
  'reaction',
  'speed up',
  'sped up',
  'slowed',
  'nightcore',
  'mashup cover',
  'guitar cover',
  'piano cover',
  'acoustic cover',
  'shorts',
  'tiktok',
  'vlog',
];

/**
 * Các hashtag rác thường gặp ở clip TikTok / Shorts cắt ghép có lời hát gốc.
 */
const SPAM_HASHTAG_REGEX =
  /#(shorts?|xh|xuhuong|fyp|viral|sad|lyrics?|music|tiktok|capcut|edit|trend|trending|bigsale\w*)\b/i;

/**
 * Bỏ toàn bộ #hashtag khỏi tiêu đề để tránh bị lừa bởi các clip rác gắn "#karaoke #music #xh".
 */
function stripHashtags(title: string): string {
  return title.replace(/#[\p{L}\p{N}_-]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Parse chuỗi thời lượng ISO 8601 từ YouTube `contentDetails.duration` (VD: "PT4M18S" -> 258 giây).
 */
export function parseIso8601DurationSeconds(isoDuration?: string): number {
  if (!isoDuration) return 0;
  const match = isoDuration.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!match) return 0;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
}

function hasAnyPhrase(normalizedText: string, phrases: readonly string[]): boolean {
  const padded = ` ${normalizedText} `;
  return phrases.some((phrase) => padded.includes(` ${phrase} `));
}

/**
 * Kiểm tra bài hát có thực sự phù hợp với thể loại đang chọn hay không.
 * Đặc biệt với tab `karaoke`: BẮT BUỘC phải là video karaoke/beat thật, loại triệt để
 * MV có lời, live concert, lyric video và clip TikTok/Shorts gắn hashtag rác.
 */
export function isValidSongForCategory(params: {
  title: string;
  channel: string;
  category: Category;
  durationSeconds?: number;
}): boolean {
  const { title, channel, category, durationSeconds } = params;
  const minDuration =
    category === 'all' ? MIN_ALL_DURATION_SECONDS : MIN_KARAOKE_DURATION_SECONDS;

  if (typeof durationSeconds === 'number' && durationSeconds > 0 && durationSeconds < minDuration) {
    return false;
  }

  // Tab "All" cho phép mọi thể loại nhạc hợp lệ (chỉ chặn video quá ngắn dạng Shorts)
  if (category === 'all') {
    return !SPAM_HASHTAG_REGEX.test(title);
  }

  const titleWithoutHashtags = stripHashtags(title);
  const normCleanTitle = normalizeVietnamese(titleWithoutHashtags);
  const normFullTitle = normalizeVietnamese(title);
  const normChannel = normalizeVietnamese(channel);

  const hasSpamHashtag = SPAM_HASHTAG_REGEX.test(title);
  const hasKaraokeInCleanTitle = hasAnyPhrase(
    normCleanTitle,
    KARAOKE_TITLE_KEYWORDS,
  );
  const hasKaraokeInChannel = hasAnyPhrase(
    normChannel,
    KARAOKE_CHANNEL_KEYWORDS,
  );
  const hasVocalOrSpamWord = hasAnyPhrase(normFullTitle, VOCAL_OR_SPAM_KEYWORDS);

  // Loại thẳng clip gắn hashtag rác (#xh, #sad, #lyrics, #shorts...) mà tiêu đề sạch không có từ karaoke/beat
  if (hasSpamHashtag && !hasKaraokeInCleanTitle) {
    return false;
  }

  if (category === 'karaoke') {
    // Tiêu đề chính (không tính hashtag) phải rõ ràng là Karaoke / Beat / Tone Nam-Nữ / Nhạc sống
    if (!hasKaraokeInCleanTitle) {
      return false;
    }
    // Loại live concert, fancam, reaction, lyrics video, official MV có giọng ca sĩ
    if (
      hasAnyPhrase(normFullTitle, [
        'live at',
        'live stage',
        'live concert',
        'fancam',
        'reaction',
        'lyric video',
        'lyrics video',
        'lyrics',
        'official mv',
        'official music video',
        'shorts',
      ])
    ) {
      return false;
    }
    // Nếu có chữ "lyric" hoặc "cover" mà không phải kênh karaoke và không có chữ "karaoke"/"beat" rõ ràng -> loại
    if (hasVocalOrSpamWord && !normCleanTitle.includes('karaoke') && !hasKaraokeInChannel) {
      return false;
    }
    return true;
  }

  if (category === 'remix') {
    const isRemix = hasAnyPhrase(normCleanTitle, ['remix', 'edm', 'lofi']);
    if (!hasKaraokeInCleanTitle && !isRemix) return false;
    if (hasVocalOrSpamWord && !hasKaraokeInCleanTitle) return false;
    return true;
  }

  if (category === 'vinahouse') {
    const isVinahouse = hasAnyPhrase(normCleanTitle, [
      'vinahouse',
      'nhac song',
      'disco',
      'remix',
    ]);
    if (!hasKaraokeInCleanTitle && !isVinahouse) return false;
    if (hasVocalOrSpamWord && !hasKaraokeInCleanTitle) return false;
    return true;
  }

  if (category === 'dj') {
    const isDj = hasAnyPhrase(normCleanTitle, [
      'dj',
      'nonstop',
      'lien khuc',
      'lk',
      'viet mix',
      'nhac san',
      'remix',
    ]);
    if (!hasKaraokeInCleanTitle && !isDj) return false;
    if (hasVocalOrSpamWord && !hasKaraokeInCleanTitle) return false;
    return true;
  }

  return true;
}

/**
 * Lọc gợi ý autocomplete: bỏ các gợi ý không liên quan karaoke (live, lyrics, vlog, reaction...)
 * khi người dùng đang ở tab Karaoke / Remix / Vinahouse / DJ.
 */
export function isCleanSuggestionForCategory(
  suggestion: string,
  category: Category,
): boolean {
  if (category === 'all') return true;
  const norm = normalizeVietnamese(suggestion);
  if (!norm) return false;

  const blocked = [
    'lyrics',
    'lyric',
    'loi bai hat',
    'official mv',
    'mv',
    'live',
    'fancam',
    'reaction',
    'vlog',
    'tiktok',
    'shorts',
    'vietsub',
    'cover',
  ];

  return !hasAnyPhrase(norm, blocked);
}
