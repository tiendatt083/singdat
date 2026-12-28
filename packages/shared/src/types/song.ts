import type { Category } from './category.js';

export type SongSource = 'seed' | 'playlist' | 'youtube_api' | 'fallback';

export interface Song {
  /** ID duy nhất trong DB */
  id: string;
  /** YouTube videoId (11 ký tự) dùng cho IFrame Player */
  videoId: string;
  /** Tiêu đề gốc hiển thị */
  title: string;
  /** Tiêu đề đã bỏ dấu tiếng Việt & chuẩn hóa chữ thường để tìm kiếm tức thì */
  normalizedTitle: string;
  /** Ảnh thumbnail chất lượng phù hợp TV & Mobile */
  thumbnail: string;
  /** Tên kênh YouTube / nhà phát hành beat */
  channel: string;
  /** Thể loại chính của bài hát */
  category: Category;
  /** Bài đề xuất nổi bật cho màn hình chính */
  isFeatured: boolean;
  /** Lượt xem thực tế trên YouTube để ưu tiên bài hot lên đầu */
  viewCount: number;
  /** Nguồn nạp dữ liệu vào DB */
  source: SongSource;
  /** Thời điểm lưu vào DB (ISO string) */
  createdAt: string;
}

export interface PaginatedSongsResponse {
  items: Song[];
  total: number;
  totalPages: number;
  page: number;
  limit: number;
  category: Category;
}

export interface SearchSongsResponse extends PaginatedSongsResponse {
  query: string;
  normalizedQuery: string;
  /** True nếu kết quả nội bộ < 6 và độ dài từ khóa >= 3 để client gợi ý tìm thêm trên YouTube */
  canFetchMoreFromYoutube: boolean;
}

export interface YoutubeSearchResponse extends PaginatedSongsResponse {
  query: string;
  normalizedQuery: string;
  effectiveQuery: string;
  fromCache: boolean;
  usedFallback: boolean;
  addedCount: number;
}

export interface SearchSuggestionItem {
  text: string;
  source: 'local' | 'youtube';
}

export interface SearchSuggestionsResponse {
  query: string;
  category: Category;
  suggestions: SearchSuggestionItem[];
}

export interface QueueItem {
  /** ID duy nhất cho từng lần chọn bài trong hàng đợi (cho phép chọn lại cùng 1 bài) */
  queueId: string;
  /** Thông tin bài hát */
  song: Song;
  /** Tên hiển thị của người/thiết bị thêm bài (VD: "TV Phòng Khách", "iPhone của Bố") */
  addedBy: string;
  /** ID client đã thêm bài */
  addedByClientId: string;
  /** Thời điểm thêm bài (Unix timestamp ms) */
  addedAt: number;
  /** Đánh dấu bài được đẩy lên ưu tiên phát tiếp theo */
  priority: boolean;
}
