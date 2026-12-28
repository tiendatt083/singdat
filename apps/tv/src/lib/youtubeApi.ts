import type { YTNamespace } from '../types/tizen';

let apiLoadPromise: Promise<YTNamespace> | null = null;

/**
 * Tải YouTube IFrame Player API đúng 1 lần duy nhất (singleton),
 * an toàn với React StrictMode và không bao giờ nạp trùng thẻ <script>.
 */
export function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('YouTube API chỉ chạy trên trình duyệt.'));
  }

  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }

  if (apiLoadPromise) {
    return apiLoadPromise;
  }

  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    const previousCallback = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      apiLoadPromise = null;
      reject(new Error('Hết thời gian tải YouTube IFrame API.'));
    }, 15_000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      previousCallback?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        apiLoadPromise = null;
        reject(new Error('YouTube IFrame API sẵn sàng nhưng thiếu YT.Player.'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        apiLoadPromise = null;
        reject(new Error('Không thể tải script YouTube IFrame API.'));
      };
      document.head.appendChild(script);
    }
  });

  return apiLoadPromise;
}
