/**
 * SingDat Design Tokens — Nguồn chân lý duy nhất cho cả TV (apps/tv) và Mobile (apps/mobile).
 * Phong cách: Ocean Twilight & Coral (tươi mới, dịu mắt, sang trọng, mượt 60fps trên Smart TV Samsung).
 */

export const COLORS = {
  bgBaseStart: '#1D5270',
  bgBaseMid: '#246A8E',
  bgBaseEnd: '#2D83A8',
  bgSurface: 'rgba(15, 44, 64, 0.80)',
  bgSurfaceHover: 'rgba(24, 68, 96, 0.94)',
  bgSurfaceElevated: 'rgba(15, 44, 64, 0.96)',
  borderSurface: 'rgba(186, 240, 255, 0.34)',
  borderFocus: '#3DF5DF',

  accentPrimary: '#3DF5DF',
  accentPrimaryGlow: 'rgba(61, 245, 223, 0.48)',
  accentSecondary: '#FF758F',
  accentSecondaryGlow: 'rgba(255, 117, 143, 0.44)',
  accentLive: '#4ADE80',
  accentLiveGlow: 'rgba(74, 222, 128, 0.42)',

  textPrimary: '#FFFFFF',
  textSecondary: '#D4EEF7',
} as const;

export const GRADIENTS = {
  bgBase: `linear-gradient(135deg, ${COLORS.bgBaseStart} 0%, ${COLORS.bgBaseMid} 52%, ${COLORS.bgBaseEnd} 100%)`,
  accentPrimary: 'linear-gradient(135deg, #3DF5DF 0%, #14B8A6 100%)',
  accentSecondary: 'linear-gradient(135deg, #FF758F 0%, #F43F5E 100%)',
} as const;

export const TYPOGRAPHY = {
  fontFamily: {
    sans: ['"Be Vietnam Pro"', 'system-ui', '-apple-system', 'sans-serif'],
  },
  /**
   * Thang cỡ chữ chuẩn cho Smart TV (1920x1080 / 1280x720, khoảng cách nhìn 2–3m).
   */
  tvScale: {
    display: { size: '2.25rem', lineHeight: '2.75rem', weight: '700' }, // 36px — Tiêu đề lớn / Mã phòng
    heading: { size: '1.75rem', lineHeight: '2.25rem', weight: '700' }, // 28px — Tiêu đề khu vực / Đang phát
    title: { size: '1.375rem', lineHeight: '1.875rem', weight: '600' }, // 22px — Tên bài hát trên thẻ
    body: { size: '1.125rem', lineHeight: '1.625rem', weight: '500' }, // 18px — Tên ca sĩ / Nút / Bàn phím
    caption: { size: '0.9375rem', lineHeight: '1.375rem', weight: '500' }, // 15px — Badge / Thời lượng (tối thiểu trên TV)
  },
  /**
   * Thang cỡ chữ chuẩn cho Mobile (360–430px, khoảng cách nhìn 30–40cm).
   */
  mobileScale: {
    display: { size: '1.5rem', lineHeight: '2rem', weight: '700' }, // 24px — Tiêu đề màn hình / Mã phòng
    heading: { size: '1.25rem', lineHeight: '1.75rem', weight: '700' }, // 20px — Tiêu đề mục
    title: { size: '1rem', lineHeight: '1.45rem', weight: '600' }, // 16px — Tên bài hát
    body: { size: '0.875rem', lineHeight: '1.25rem', weight: '500' }, // 14px — Ca sĩ / Nút / Nhập liệu
    caption: { size: '0.75rem', lineHeight: '1rem', weight: '500' }, // 12px — Badge / Thời lượng / Nhãn phụ
  },
} as const;

/**
 * Chuẩn chuyển động bắt buộc CHỈ animate `transform` và `opacity` để TV Samsung đời cũ giữ mượt 60fps.
 */
export const MOTION = {
  focus: {
    durationMs: 180,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    scale: 1.03,
  },
  press: {
    durationMs: 100,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    scale: 0.96,
  },
  panelSwitch: {
    durationMs: 220,
    easing: 'ease-out',
    translateY: '8px',
  },
  videoZoom: {
    durationMs: 280,
    easing: 'cubic-bezier(0.4, 0, 0.2, 1)',
  },
  toast: {
    enterDurationMs: 200,
    autoHideMs: 2200,
    easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
  },
  marquee: {
    durationSec: 16,
  },
} as const;

export const TV_PERFORMANCE_RULES = {
  /** Không dùng backdrop-blur nặng trên TV; ưu tiên nền bán trong suốt sắc nét */
  allowHeavyBackdropBlurOnTv: false,
  /** Chỉ cho phép transition/animation trên compositor properties */
  allowedAnimatedProperties: ['transform', 'opacity'] as const,
  /** Vùng an toàn chống cắt viền overscan trên TV đời cũ */
  overscanSafePaddingPx: 24,
} as const;

export const DESIGN_TOKENS = {
  colors: COLORS,
  gradients: GRADIENTS,
  typography: TYPOGRAPHY,
  motion: MOTION,
  tvPerformance: TV_PERFORMANCE_RULES,
} as const;

export type DesignTokens = typeof DESIGN_TOKENS;
