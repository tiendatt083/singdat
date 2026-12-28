import { COLORS, GRADIENTS, MOTION, TYPOGRAPHY } from './design-tokens.js';

/**
 * Tailwind CSS v3 Preset dùng chung cho cả apps/tv và apps/mobile,
 * đảm bảo đồng bộ 100% màu sắc, font chữ, thang cỡ chữ và chuyển động 60fps.
 */
export const singdatTailwindPreset = {
  theme: {
    extend: {
      fontFamily: {
        sans: [...TYPOGRAPHY.fontFamily.sans],
      },
      colors: {
        'base-start': COLORS.bgBaseStart,
        'base-mid': COLORS.bgBaseMid,
        'base-end': COLORS.bgBaseEnd,
        surface: COLORS.bgSurface,
        'surface-hover': COLORS.bgSurfaceHover,
        'surface-elevated': COLORS.bgSurfaceElevated,
        'surface-border': COLORS.borderSurface,
        'accent-primary': COLORS.accentPrimary,
        'accent-secondary': COLORS.accentSecondary,
        'accent-live': COLORS.accentLive,
        'ink-primary': COLORS.textPrimary,
        'ink-secondary': COLORS.textSecondary,
      },
      backgroundImage: {
        'singdat-base': GRADIENTS.bgBase,
        'singdat-primary': GRADIENTS.accentPrimary,
        'singdat-secondary': GRADIENTS.accentSecondary,
      },
      borderColor: {
        surface: COLORS.borderSurface,
        focus: COLORS.borderFocus,
      },
      boxShadow: {
        'focus-cyan': `0 0 0 2px ${COLORS.accentPrimary}, 0 0 18px ${COLORS.accentPrimaryGlow}`,
        'glow-magenta': `0 0 16px ${COLORS.accentSecondaryGlow}`,
        'glow-live': `0 0 14px ${COLORS.accentLiveGlow}`,
      },
      fontSize: {
        // TV scale (nhìn rõ từ 2–3m)
        'tv-display': [
          TYPOGRAPHY.tvScale.display.size,
          { lineHeight: TYPOGRAPHY.tvScale.display.lineHeight, fontWeight: TYPOGRAPHY.tvScale.display.weight },
        ],
        'tv-heading': [
          TYPOGRAPHY.tvScale.heading.size,
          { lineHeight: TYPOGRAPHY.tvScale.heading.lineHeight, fontWeight: TYPOGRAPHY.tvScale.heading.weight },
        ],
        'tv-title': [
          TYPOGRAPHY.tvScale.title.size,
          { lineHeight: TYPOGRAPHY.tvScale.title.lineHeight, fontWeight: TYPOGRAPHY.tvScale.title.weight },
        ],
        'tv-body': [
          TYPOGRAPHY.tvScale.body.size,
          { lineHeight: TYPOGRAPHY.tvScale.body.lineHeight, fontWeight: TYPOGRAPHY.tvScale.body.weight },
        ],
        'tv-caption': [
          TYPOGRAPHY.tvScale.caption.size,
          { lineHeight: TYPOGRAPHY.tvScale.caption.lineHeight, fontWeight: TYPOGRAPHY.tvScale.caption.weight },
        ],
        // Mobile scale
        'mobile-display': [
          TYPOGRAPHY.mobileScale.display.size,
          { lineHeight: TYPOGRAPHY.mobileScale.display.lineHeight, fontWeight: TYPOGRAPHY.mobileScale.display.weight },
        ],
        'mobile-heading': [
          TYPOGRAPHY.mobileScale.heading.size,
          { lineHeight: TYPOGRAPHY.mobileScale.heading.lineHeight, fontWeight: TYPOGRAPHY.mobileScale.heading.weight },
        ],
        'mobile-title': [
          TYPOGRAPHY.mobileScale.title.size,
          { lineHeight: TYPOGRAPHY.mobileScale.title.lineHeight, fontWeight: TYPOGRAPHY.mobileScale.title.weight },
        ],
        'mobile-body': [
          TYPOGRAPHY.mobileScale.body.size,
          { lineHeight: TYPOGRAPHY.mobileScale.body.lineHeight, fontWeight: TYPOGRAPHY.mobileScale.body.weight },
        ],
        'mobile-caption': [
          TYPOGRAPHY.mobileScale.caption.size,
          { lineHeight: TYPOGRAPHY.mobileScale.caption.lineHeight, fontWeight: TYPOGRAPHY.mobileScale.caption.weight },
        ],
      },
      transitionDuration: {
        press: `${MOTION.press.durationMs}ms`,
        focus: `${MOTION.focus.durationMs}ms`,
        toast: `${MOTION.toast.enterDurationMs}ms`,
        panel: `${MOTION.panelSwitch.durationMs}ms`,
        zoom: `${MOTION.videoZoom.durationMs}ms`,
      },
      transitionTimingFunction: {
        focus: MOTION.focus.easing,
        panel: MOTION.panelSwitch.easing,
        zoom: MOTION.videoZoom.easing,
      },
      scale: {
        focus: String(MOTION.focus.scale),
        press: String(MOTION.press.scale),
      },
      keyframes: {
        'panel-enter': {
          '0%': { opacity: '0', transform: `translate3d(0, ${MOTION.panelSwitch.translateY}, 0)` },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        'toast-enter': {
          '0%': { opacity: '0', transform: 'translate3d(0, -12px, 0)' },
          '100%': { opacity: '1', transform: 'translate3d(0, 0, 0)' },
        },
        marquee: {
          '0%, 12%': { transform: 'translate3d(0, 0, 0)' },
          '88%, 100%': { transform: 'translate3d(-50%, 0, 0)' },
        },
      },
      animation: {
        'panel-enter': `panel-enter ${MOTION.panelSwitch.durationMs}ms ${MOTION.panelSwitch.easing} forwards`,
        'toast-enter': `toast-enter ${MOTION.toast.enterDurationMs}ms ${MOTION.toast.easing} forwards`,
        marquee: `marquee ${MOTION.marquee.durationSec}s linear infinite`,
      },
    },
  },
} as const;
