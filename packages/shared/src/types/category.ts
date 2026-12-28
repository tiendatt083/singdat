/**
 * Đúng 5 thể loại nhạc chính thức của SingDat (KHÔNG có "thêm").
 */
export type Category = 'karaoke' | 'all' | 'remix' | 'vinahouse' | 'dj';

/**
 * Thể loại cụ thể gán cho từng bài hát (trừ bộ lọc tổng 'all').
 */
export type SongCategory = Exclude<Category, 'all'>;

export interface CategoryOption {
  readonly id: Category;
  readonly label: string;
  readonly shortLabel: string;
  readonly queryHint: string;
}

export const CATEGORY_OPTIONS: readonly CategoryOption[] = [
  {
    id: 'karaoke',
    label: 'Karaoke',
    shortLabel: 'Karaoke',
    queryHint: 'karaoke beat',
  },
  {
    id: 'all',
    label: 'Tất cả',
    shortLabel: 'Tất cả',
    queryHint: '',
  },
  {
    id: 'remix',
    label: 'Remix',
    shortLabel: 'Remix',
    queryHint: 'remix',
  },
  {
    id: 'vinahouse',
    label: 'Vinahouse',
    shortLabel: 'Vinahouse',
    queryHint: 'vinahouse',
  },
  {
    id: 'dj',
    label: 'DJ',
    shortLabel: 'DJ',
    queryHint: 'dj nonstop',
  },
] as const;

export const CATEGORY_IDS: readonly Category[] = [
  'karaoke',
  'all',
  'remix',
  'vinahouse',
  'dj',
] as const;

export function isCategory(value: unknown): value is Category {
  return typeof value === 'string' && (CATEGORY_IDS as readonly string[]).includes(value);
}
