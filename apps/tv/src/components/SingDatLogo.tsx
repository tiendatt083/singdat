import { useId } from 'react';

interface SingDatLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'hud' | 'hud-fullscreen';
  showWordmark?: boolean;
  showIcon?: boolean;
  className?: string;
}

/**
 * Logo & Monogram SingDat theo phong cách tối giản hình học hiện đại:
 * - Monogram chữ "S" kiến trúc ghép đôi (Trắng bạch kim + Cyan đặc trưng), sắc nét ở mọi kích thước.
 * - Typography thanh lịch, cân đối, không lạm dụng hiệu ứng phát sáng hay chi tiết rườm rà.
 */
export function SingDatLogo({
  size = 'md',
  showWordmark = true,
  showIcon = true,
  className = '',
}: SingDatLogoProps) {
  const uid = useId().replace(/:/g, '');

  const iconSizeClass =
    size === 'sm'
      ? 'w-8 h-8'
      : size === 'lg'
        ? 'w-16 h-16 xl:w-20 xl:h-20'
        : size === 'hud'
          ? 'w-6 h-6 xl:w-7 xl:h-7'
          : size === 'hud-fullscreen'
            ? 'w-10 h-10 xl:w-12 xl:h-12'
            : 'w-9 h-9 xl:w-10 xl:h-10';

  const wordmarkClass =
    size === 'sm'
      ? 'text-[19px]'
      : size === 'lg'
        ? 'text-[42px] xl:text-[50px]'
        : size === 'hud'
          ? 'text-[22px] xl:text-[26px]'
          : size === 'hud-fullscreen'
            ? 'text-[40px] xl:text-[46px]'
            : 'text-[23px] xl:text-[26px]';

  const gapClass =
    size === 'lg'
      ? 'flex-col space-y-3'
      : size === 'hud-fullscreen'
        ? 'space-x-3'
        : size === 'hud'
          ? 'space-x-2'
          : 'space-x-2.5';

  return (
    <div
      className={`inline-flex items-center select-none shrink-0 ${gapClass} ${className}`}
    >
      {showIcon && (
        <svg
          className={`${iconSizeClass} shrink-0`}
          viewBox="0 0 512 512"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`${uid}-tile`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#1E4352" />
              <stop offset="55%" stopColor="#142C38" />
              <stop offset="100%" stopColor="#0B1920" />
            </linearGradient>
            <linearGradient id={`${uid}-edge`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.24" />
              <stop offset="50%" stopColor="#FFFFFF" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#2DD4BF" stopOpacity="0.34" />
            </linearGradient>
            <linearGradient id={`${uid}-cyan`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5EEAD4" />
              <stop offset="100%" stopColor="#14B8A6" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="512" height="512" rx="116" fill={`url(#${uid}-tile)`} />
          <rect
            x="4"
            y="4"
            width="504"
            height="504"
            rx="112"
            fill="none"
            stroke={`url(#${uid}-edge)`}
            strokeWidth="8"
          />

          <g transform="translate(256, 256)">
            <path
              d="M 94 -138 L -38 -138 C -88 -138 -120 -108 -120 -68 C -120 -30 -92 -10 -44 -10 L 36 -10 C 48 -10 58 -19 58 -31 C 58 -43 48 -52 36 -52 L -42 -52 C -64 -52 -74 -58 -74 -72 C -74 -86 -62 -94 -36 -94 L 94 -94 C 108 -94 118 -104 118 -116 C 118 -128 108 -138 94 -138 Z"
              fill="#F8FAFC"
            />
            <path
              transform="rotate(180)"
              d="M 94 -138 L -38 -138 C -88 -138 -120 -108 -120 -68 C -120 -30 -92 -10 -44 -10 L 36 -10 C 48 -10 58 -19 58 -31 C 58 -43 48 -52 36 -52 L -42 -52 C -64 -52 -74 -58 -74 -72 C -74 -86 -62 -94 -36 -94 L 94 -94 C 108 -94 118 -104 118 -116 C 118 -128 108 -138 94 -138 Z"
              fill={`url(#${uid}-cyan)`}
            />
          </g>
        </svg>
      )}

      {showWordmark && (
        <span
          className={`${wordmarkClass} tracking-[-0.035em] leading-none inline-flex items-baseline`}
        >
          <span className="font-semibold text-ink-primary">Sing</span>
          <span className="font-extrabold text-accent-primary">Dat</span>
        </span>
      )}
    </div>
  );
}
