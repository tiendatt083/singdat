import { useEffect, useState, type ReactNode } from 'react';

const DESIGN_WIDTH = 1920;
const DESIGN_HEIGHT = 1080;

interface ViewportTransform {
  scale: number;
  canvasWidth: number;
  canvasHeight: number;
}

function computeViewportTransform(): ViewportTransform {
  const vw = window.innerWidth || DESIGN_WIDTH;
  const vh = window.innerHeight || DESIGN_HEIGHT;
  const scale = Math.min(vw / DESIGN_WIDTH, vh / DESIGN_HEIGHT);
  // Mở rộng chiều dài/rộng nội bộ khớp 100% tỉ lệ cửa sổ thật -> KHÔNG bao giờ có 2 dải trống hai bên hay trên/dưới
  const canvasWidth = Math.ceil(vw / scale);
  const canvasHeight = Math.ceil(vh / scale);
  return { scale, canvasWidth, canvasHeight };
}

interface TvViewportScalerProps {
  children: ReactNode;
}

/**
 * Khung co giãn tỉ lệ chuẩn Smart TV 16:9 (1920×1080 Scale-to-Fit):
 * - Giữ 100% bố cục, cỡ chữ, bàn phím, nút đáy luôn đồng nhất tuyệt đối trên mọi màn hình
 *   (TV HD 720p, Full HD 1080p, 4K, laptop Windows scale 125%-150%, hay kéo thu nhỏ cửa sổ).
 * - Chỉ dùng GPU transform: scale() nên giữ nguyên 60fps trên TV Samsung Tizen.
 */
export function TvViewportScaler({ children }: TvViewportScalerProps) {
  const [vp, setVp] = useState<ViewportTransform>(computeViewportTransform);

  useEffect(() => {
    let rafId: number | null = null;
    const handleResize = () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      rafId = window.requestAnimationFrame(() => {
        setVp(computeViewportTransform());
        rafId = null;
      });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return (
    <div className="fixed inset-0 w-screen h-screen bg-singdat-base overflow-hidden select-none">
      <div
        id="tv-stage-canvas"
        data-testid="tv-stage-canvas"
        style={{
          width: `${vp.canvasWidth}px`,
          height: `${vp.canvasHeight}px`,
          transform: `scale(${vp.scale})`,
          transformOrigin: 'top left',
        }}
        className="relative overflow-hidden bg-singdat-base text-ink-primary will-change-transform"
      >
        {children}
      </div>
    </div>
  );
}
