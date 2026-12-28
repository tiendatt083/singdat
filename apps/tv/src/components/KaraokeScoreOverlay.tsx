import { useEffect, useState } from 'react';
import type { KaraokeScoreData } from '../store/useKaraokeStore';

interface KaraokeScoreOverlayProps {
  scoreData: KaraokeScoreData | null;
  isFullscreen: boolean;
}

/**
 * Âm thanh chúc mừng ngắn vui tai bằng Web Audio API (không cần file mp3 ngoài,
 * bọc try/catch an toàn tuyệt đối trên mọi Smart TV).
 */
function playCelebrationChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 - E5 - G5 - C6
    const start = ctx.currentTime + 0.04;

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start + idx * 0.09);

      gain.gain.setValueAtTime(0.001, start + idx * 0.09);
      gain.gain.exponentialRampToValueAtTime(0.12, start + idx * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + idx * 0.09 + 0.45);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start + idx * 0.09);
      osc.stop(start + idx * 0.09 + 0.48);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1100);
  } catch {
    // Bỏ qua nếu thiết bị chặn audio tự động
  }
}

/**
 * Màn hình chấm điểm karaoke tối giản, hiển thị 5 giây rồi tự động chuyển bài kế tiếp.
 */
export function KaraokeScoreOverlay({
  scoreData,
  isFullscreen,
}: KaraokeScoreOverlayProps) {
  const [displayedScore, setDisplayedScore] = useState(0);

  useEffect(() => {
    if (!scoreData) {
      setDisplayedScore(0);
      return;
    }

    playCelebrationChime();

    // Hiệu ứng điểm nhảy mượt từ 0 -> score trong 900ms
    const animDuration = 900;
    const animStart = performance.now();
    let rafId = 0;

    const tickScore = (now: number) => {
      const progress = Math.min(1, (now - animStart) / animDuration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayedScore(Math.round(scoreData.score * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tickScore);
      }
    };
    rafId = window.requestAnimationFrame(tickScore);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [scoreData]);

  if (!scoreData) return null;

  const isTopRank = scoreData.score >= 95;

  return (
    <div
      data-testid="karaoke-score-overlay"
      className="sd-panel-enter absolute inset-0 z-30 bg-singdat-base flex flex-col items-center justify-center text-center px-6 py-4 select-none"
    >
      {/* Nhãn danh hiệu */}
      <span
        className={`rounded-full font-extrabold uppercase tracking-widest border ${
          isTopRank
            ? 'bg-accent-primary/20 border-accent-primary text-accent-primary shadow-focus-cyan'
            : 'bg-accent-secondary/20 border-accent-secondary text-accent-secondary shadow-glow-magenta'
        } ${isFullscreen ? 'px-6 py-2 text-tv-title mb-4' : 'px-4 py-1 text-[14px] xl:text-[15px] mb-2.5'}`}
      >
        ★ {scoreData.rank} ★
      </span>

      {/* Con số điểm nổi bật */}
      <div className="flex items-baseline justify-center space-x-2">
        <span
          className={`font-extrabold tabular-nums leading-none bg-gradient-to-r from-accent-primary via-ink-primary to-accent-secondary bg-clip-text text-transparent ${
            isFullscreen ? 'text-[156px]' : 'text-[76px] xl:text-[92px]'
          }`}
        >
          {displayedScore}
        </span>
        <span
          className={`font-bold text-ink-secondary ${
            isFullscreen ? 'text-tv-display' : 'text-[20px] xl:text-[24px]'
          }`}
        >
          điểm
        </span>
      </div>

      {/* Lời khen */}
      <p
        className={`text-ink-primary font-semibold ${
          isFullscreen ? 'text-tv-heading mt-4' : 'text-[16px] xl:text-[20px] mt-2'
        }`}
      >
        {scoreData.subtitle}
      </p>
    </div>
  );
}
