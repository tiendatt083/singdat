import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { MOTION } from '@singdat/shared';
import { loadYouTubeIframeApi } from '../lib/youtubeApi';
import { useKaraokeStore } from '../store/useKaraokeStore';
import type { YTPlayerInstance } from '../types/tizen';
import { KaraokeScoreOverlay } from './KaraokeScoreOverlay';
import { SingDatLogo } from './SingDatLogo';
import { VideoTopHud } from './VideoTopHud';

interface CleanYouTubePlayerProps {
  /** Class cho khung giữ chỗ Mini-player (ví dụ: aspect-video w-full) */
  className?: string;
}

const FULLSCREEN_HINT_DURATION_MS = 5000;
const ERROR_SKIP_DELAY_MS = 2000;
/**
 * Tự động chuyển sang màn hình chấm điểm trước khi video kết thúc 12 giây (với bài >= 2 phút)
 * để che & cắt sạch hoàn toàn các thẻ End Screen gợi ý video / nút đăng ký kênh của YouTube ở đoạn outro.
 */
const OUTRO_SKIP_THRESHOLD_SECONDS = 12;
const MIN_DURATION_FOR_OUTRO_SKIP_SECONDS = 120;
const VIRTUAL_WIDTH = 1920;
const VIRTUAL_HEIGHT = 1080;
const VIRTUAL_LETTERBOX_PAD = 140;

const QUALITY_PRIORITY = ['hd1080', 'hd720', 'large'] as const;
const YT_BRIDGE_ID = 'singdat-yt-bridge';

function resolveYoutubeBridgeUrl(): string {
  const configured = (import.meta.env.VITE_MOBILE_URL ?? '').trim().replace(/\/+$/, '');
  const base = configured || 'https://singdat.vercel.app';
  return `${base}/yt-bridge.html`;
}

/**
 * Trình phát YouTube IFrame sạch 100% và Persistent:
 * - Khởi tạo đúng 1 instance duy nhất, KHÔNG unmount khi bật/tắt Fullscreen.
 * - Ẩn triệt để mọi nút điều khiển, thanh timeline đỏ, logo tương tác của YouTube.
 * - Phủ lớp Tạm dừng (Custom Pause Overlay) và Màn hình chờ (Idle State) chuẩn Dark Karaoke Neon.
 * - Hiệu ứng Thu phóng 280ms dùng GPU-only FLIP transform (60fps trên TV Samsung đời cũ).
 */
export function CleanYouTubePlayer({ className = '' }: CleanYouTubePlayerProps) {
  const currentSong = useKaraokeStore((s) => s.currentSong);
  const isPlaying = useKaraokeStore((s) => s.isPlaying);
  const volume = useKaraokeStore((s) => s.volume);
  const isFullscreen = useKaraokeStore((s) => s.isFullscreen);
  const replayNonce = useKaraokeStore((s) => s.replayNonce);
  const scoreOverlay = useKaraokeStore((s) => s.scoreOverlay);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const ytMountRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const isPlayerReadyRef = useRef(false);
  const loadedQueueIdRef = useRef<string | null>(null);
  const outroTriggeredQueueIdRef = useRef<string | null>(null);
  const errorSkipTimerRef = useRef<number | null>(null);
  const lastRectRef = useRef<DOMRect | null>(null);
  const prevFullscreenRef = useRef<boolean>(isFullscreen);

  const [ytState, setYtState] = useState<number>(-1);
  const [hasStartedCurrent, setHasStartedCurrent] = useState(false);
  const [isResumingFromPause, setIsResumingFromPause] = useState(false);
  const [showFullscreenHint, setShowFullscreenHint] = useState(false);
  const bezelHideTimerRef = useRef<number | null>(null);
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>({
    width: 640,
    height: 360,
  });

  const disableYouTubeCaptions = (target: YTPlayerInstance) => {
    try {
      target.unloadModule?.('captions');
      target.unloadModule?.('cc');
      target.setOption?.('captions', 'track', {});
    } catch {
      // Bỏ qua nếu module phụ đề chưa tải
    }
  };

  /**
   * Ép YouTube chọn độ phân giải cao nhất khả dụng (ưu tiên 4K / 1440p / 1080p / 720p).
   */
  const requestBestQuality = (target: YTPlayerInstance) => {
    try {
      const levels = target.getAvailableQualityLevels?.() ?? [];
      let chosen: string = 'hd1080';
      for (const candidate of QUALITY_PRIORITY) {
        if (levels.includes(candidate)) {
          chosen = candidate;
          break;
        }
      }
      target.setPlaybackQuality?.(chosen);
      target.setPlaybackQualityRange?.(chosen, chosen);
    } catch {
      // Bỏ qua nếu YouTube chưa sẵn sàng danh sách chất lượng
    }
  };

  const clearErrorSkipTimer = () => {
    if (errorSkipTimerRef.current !== null) {
      window.clearTimeout(errorSkipTimerRef.current);
      errorSkipTimerRef.current = null;
    }
  };

  const clearBezelHideTimer = () => {
    if (bezelHideTimerRef.current !== null) {
      window.clearTimeout(bezelHideTimerRef.current);
      bezelHideTimerRef.current = null;
    }
  };

  // 1. Khởi tạo YouTube IFrame Player API đúng 1 lần duy nhất
  // - Trên Tizen Smart TV (.wgt chạy qua giao thức file://): dùng HTTPS Bridge (singdat.vercel.app/yt-bridge.html)
  //   để trình phát YouTube luôn nhận được Referer/Origin HTTPS hợp lệ -> không bao giờ dính lỗi 153.
  // - Trên HTTP/HTTPS thường: dùng trực tiếp YouTube IFrame API.
  useEffect(() => {
    let isDisposed = false;
    let bridgeMessageHandler: ((event: MessageEvent) => void) | null = null;

    const handlePlayerReady = (target: YTPlayerInstance) => {
      if (isDisposed) return;
      isPlayerReadyRef.current = true;
      disableYouTubeCaptions(target);
      requestBestQuality(target);

      const store = useKaraokeStore.getState();
      try {
        target.setVolume(store.volume);
      } catch {
        // Bỏ qua
      }

      if (store.currentSong) {
        loadedQueueIdRef.current = store.currentSong.queueId;
        target.loadVideoById({
          videoId: store.currentSong.song.videoId,
          startSeconds: 0,
          suggestedQuality: 'hd1080',
        });
        requestBestQuality(target);
        if (!store.isPlaying) {
          target.pauseVideo();
        }
      }
    };

    const handlePlayerStateChange = (target: YTPlayerInstance, data: number) => {
      if (isDisposed) return;
      setYtState(data);

      // Tắt phụ đề tự động & yêu cầu chất lượng cao nhất mỗi khi nạp/phát video
      if (data === 1 || data === 3) {
        disableYouTubeCaptions(target);
        requestBestQuality(target);
      }

      // PLAYING (1) -> xóa timer lỗi cũ & đợi 950ms để icon bezel & vệt mờ mặc định của YouTube tắt hẳn rồi mới mở video
      if (data === 1) {
        clearErrorSkipTimer();
        clearBezelHideTimer();
        bezelHideTimerRef.current = window.setTimeout(() => {
          bezelHideTimerRef.current = null;
          setHasStartedCurrent(true);
          setIsResumingFromPause(false);
        }, 950);
        const store = useKaraokeStore.getState();
        if (!store.isPlaying && store.currentSong) {
          store.togglePlay(true);
        }
      }

      // ENDED (0) -> hiện bảng chấm điểm 5 giây rồi tự động chuyển bài kế tiếp
      if (data === 0) {
        clearErrorSkipTimer();
        useKaraokeStore.getState().finishCurrentSongWithScore();
      }
    };

    const handlePlayerError = (data: number) => {
      if (isDisposed) return;
      clearErrorSkipTimer();
      const store = useKaraokeStore.getState();
      if (!store.currentSong) return;

      store.showToast(
        `Video lỗi không phát được (mã ${data}), tự chuyển bài sau 2 giây...`,
        'warning',
      );

      errorSkipTimerRef.current = window.setTimeout(() => {
        errorSkipTimerRef.current = null;
        useKaraokeStore.getState().nextSong();
      }, ERROR_SKIP_DELAY_MS);
    };

    const mountBridgePlayer = () => {
      if (!ytMountRef.current || playerRef.current) return;

      const iframe = document.createElement('iframe');
      iframe.src = resolveYoutubeBridgeUrl();
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
      iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
      iframe.setAttribute('tabindex', '-1');
      iframe.setAttribute('aria-hidden', 'true');
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.style.pointerEvents = 'none';

      ytMountRef.current.innerHTML = '';
      ytMountRef.current.appendChild(iframe);

      let cachedTime = 0;
      let cachedDuration = 0;
      let cachedMuted = false;
      let cachedState = -1;

      const postCommand = (payload: Record<string, unknown>) => {
        try {
          iframe.contentWindow?.postMessage(
            { ...payload, target: YT_BRIDGE_ID },
            '*',
          );
        } catch {
          // Bỏ qua nếu iframe chưa sẵn sàng
        }
      };

      const adapter: YTPlayerInstance = {
        loadVideoById: (arg) => {
          cachedTime = 0;
          cachedDuration = 0;
          const videoId = typeof arg === 'string' ? arg : arg.videoId;
          const startSeconds = typeof arg === 'string' ? 0 : arg.startSeconds ?? 0;
          const suggestedQuality =
            typeof arg === 'string' ? 'hd1080' : arg.suggestedQuality ?? 'hd1080';
          const store = useKaraokeStore.getState();
          postCommand({
            type: 'yt:load',
            videoId,
            startSeconds,
            suggestedQuality,
            volume: store.volume,
            autoplay: store.isPlaying,
          });
        },
        cueVideoById: (videoId, startSeconds = 0) => {
          cachedTime = 0;
          cachedDuration = 0;
          postCommand({
            type: 'yt:load',
            videoId,
            startSeconds,
            suggestedQuality: 'hd1080',
            volume: useKaraokeStore.getState().volume,
            autoplay: false,
          });
        },
        playVideo: () => postCommand({ type: 'yt:play' }),
        pauseVideo: () => postCommand({ type: 'yt:pause' }),
        stopVideo: () => {
          cachedTime = 0;
          cachedDuration = 0;
          postCommand({ type: 'yt:stop' });
        },
        seekTo: (seconds) => {
          cachedTime = seconds;
          postCommand({ type: 'yt:seek', seconds });
        },
        setVolume: (vol) => {
          cachedMuted = vol === 0;
          postCommand({ type: 'yt:volume', volume: vol });
        },
        getVolume: () => useKaraokeStore.getState().volume,
        mute: () => {
          cachedMuted = true;
          postCommand({ type: 'yt:volume', volume: 0 });
        },
        unMute: () => {
          cachedMuted = false;
          postCommand({ type: 'yt:volume', volume: useKaraokeStore.getState().volume });
        },
        isMuted: () => cachedMuted,
        getCurrentTime: () => cachedTime,
        getDuration: () => cachedDuration,
        getPlayerState: () => cachedState,
        getAvailableQualityLevels: () => ['hd1080', 'hd720'],
        setPlaybackQuality: () => postCommand({ type: 'yt:quality' }),
        setPlaybackQualityRange: () => postCommand({ type: 'yt:quality' }),
        getIframe: () => iframe,
        destroy: () => {
          if (iframe.parentNode) {
            iframe.parentNode.removeChild(iframe);
          }
        },
      };

      bridgeMessageHandler = (event: MessageEvent) => {
        if (isDisposed) return;
        const msg = event.data as
          | {
              source?: string;
              type?: string;
              data?: number;
              currentTime?: number;
              duration?: number;
            }
          | null;
        if (!msg || msg.source !== YT_BRIDGE_ID) return;

        if (msg.type === 'yt:ready') {
          handlePlayerReady(adapter);
        } else if (msg.type === 'yt:state' && typeof msg.data === 'number') {
          cachedState = msg.data;
          handlePlayerStateChange(adapter, msg.data);
        } else if (msg.type === 'yt:error' && typeof msg.data === 'number') {
          handlePlayerError(msg.data);
        } else if (msg.type === 'yt:progress') {
          if (typeof msg.currentTime === 'number' && Number.isFinite(msg.currentTime)) {
            cachedTime = msg.currentTime;
          }
          if (typeof msg.duration === 'number' && Number.isFinite(msg.duration)) {
            cachedDuration = msg.duration;
          }
        }
      };

      window.addEventListener('message', bridgeMessageHandler);
      playerRef.current = adapter;
    };

    const mountDirectPlayer = async () => {
      try {
        const YT = await loadYouTubeIframeApi();
        if (isDisposed || !ytMountRef.current || playerRef.current) return;

        // Tạo node con độc lập để YouTube thay thế thành <iframe> mà không làm lệch React DOM
        const hostEl = document.createElement('div');
        hostEl.style.width = '100%';
        hostEl.style.height = '100%';
        ytMountRef.current.innerHTML = '';
        ytMountRef.current.appendChild(hostEl);

        const player = new YT.Player(hostEl, {
          width: '100%',
          height: '100%',
          playerVars: {
            autoplay: 1,
            controls: 0,
            disablekb: 1,
            fs: 0,
            cc_load_policy: 0,
            iv_load_policy: 3,
            rel: 0,
            modestbranding: 1,
            playsinline: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: ({ target }) => {
              // Chặn triệt để chuột & focus chạm vào iframe
              try {
                const iframe = target.getIframe();
                iframe.style.pointerEvents = 'none';
                iframe.style.width = '100%';
                iframe.style.height = '100%';
                iframe.style.border = '0';
                iframe.setAttribute('tabindex', '-1');
                iframe.setAttribute('aria-hidden', 'true');
                iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
              } catch {
                // Bỏ qua nếu iframe chưa sẵn sàng
              }
              handlePlayerReady(target);
            },
            onStateChange: ({ target, data }) => {
              handlePlayerStateChange(target, data);
            },
            onError: ({ data }) => {
              handlePlayerError(data);
            },
          },
        });

        playerRef.current = player;
      } catch (err) {
        console.warn('[CleanYouTubePlayer] Không thể khởi tạo YouTube API:', err);
      }
    };

    const isFileProtocol =
      window.location.protocol !== 'http:' &&
      window.location.protocol !== 'https:';

    if (isFileProtocol) {
      mountBridgePlayer();
    } else {
      void mountDirectPlayer();
    }

    return () => {
      isDisposed = true;
      if (bridgeMessageHandler) {
        window.removeEventListener('message', bridgeMessageHandler);
        bridgeMessageHandler = null;
      }
      clearErrorSkipTimer();
      clearBezelHideTimer();
      isPlayerReadyRef.current = false;
      loadedQueueIdRef.current = null;
      if (playerRef.current) {
        try {
          playerRef.current.destroy();
        } catch {
          // Bỏ qua
        }
        playerRef.current = null;
      }
    };
  }, []);

  // 2. Nạp bài mới khi currentSong thay đổi (KHÔNG bị ảnh hưởng bởi Fullscreen)
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isPlayerReadyRef.current) return;

    clearErrorSkipTimer();

    if (!currentSong) {
      loadedQueueIdRef.current = null;
      outroTriggeredQueueIdRef.current = null;
      setYtState(-1);
      setHasStartedCurrent(false);
      setIsResumingFromPause(false);
      try {
        player.stopVideo();
      } catch {
        // Bỏ qua
      }
      return;
    }

    if (loadedQueueIdRef.current !== currentSong.queueId) {
      loadedQueueIdRef.current = currentSong.queueId;
      outroTriggeredQueueIdRef.current = null;
      setHasStartedCurrent(false);
      setIsResumingFromPause(false);
      setYtState(3); // Buffering
      try {
        player.setVolume(useKaraokeStore.getState().volume);
        player.loadVideoById({
          videoId: currentSong.song.videoId,
          startSeconds: 0,
          suggestedQuality: 'hd1080',
        });
        disableYouTubeCaptions(player);
        requestBestQuality(player);
        if (!useKaraokeStore.getState().isPlaying) {
          player.pauseVideo();
        }
      } catch {
        // Bỏ qua
      }
    }
  }, [currentSong]);

  // 3. Đồng bộ Play / Pause (giữ lớp che 950ms khi vừa Tiếp tục từ Tạm dừng để ẩn sạch icon bezel của YouTube)
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isPlayerReadyRef.current || !currentSong) return;

    try {
      if (isPlaying) {
        if (ytState === 2) {
          clearBezelHideTimer();
          setHasStartedCurrent(false);
          setIsResumingFromPause(true);
        }
        player.playVideo();
      } else {
        clearBezelHideTimer();
        setIsResumingFromPause(false);
        player.pauseVideo();
      }
    } catch {
      // Bỏ qua
    }
  }, [isPlaying, currentSong]);

  // 4. Đồng bộ Hát lại (Replay) — giữ lớp che 950ms nếu đang từ trạng thái tạm dừng để ẩn sạch icon bezel YouTube
  useEffect(() => {
    if (replayNonce === 0) return;
    const player = playerRef.current;
    if (!player || !isPlayerReadyRef.current || !currentSong) return;

    outroTriggeredQueueIdRef.current = null;
    if (ytState === 2) {
      clearBezelHideTimer();
      setHasStartedCurrent(false);
      setIsResumingFromPause(true);
    }
    try {
      player.seekTo(0, true);
      player.playVideo();
    } catch {
      // Bỏ qua
    }
  }, [replayNonce, currentSong]);

  // 5. Đồng bộ Âm lượng (0..100)
  useEffect(() => {
    const player = playerRef.current;
    if (!player || !isPlayerReadyRef.current) return;

    try {
      player.setVolume(volume);
      if (volume === 0) {
        player.mute();
      } else if (player.isMuted()) {
        player.unMute();
      }
    } catch {
      // Bỏ qua
    }
  }, [volume]);

  // 6. Cập nhật tiến trình currentTime / duration & tự chuyển sang chấm điểm trước đoạn outro End Screen YouTube
  useEffect(() => {
    if (!currentSong) return;

    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player || !isPlayerReadyRef.current) return;
      try {
        const currentTime = player.getCurrentTime();
        const duration = player.getDuration();
        if (Number.isFinite(currentTime) && Number.isFinite(duration)) {
          const store = useKaraokeStore.getState();
          store.setPlaybackProgress(currentTime, duration);

          // Khi bài hát gần hết (còn <= 12 giây cuối outro trên bài >= 2 phút):
          // chủ động bật màn hình chấm điểm SingDat để không bao giờ lộ thẻ End Screen của YouTube
          const remaining = duration - currentTime;
          if (
            duration >= MIN_DURATION_FOR_OUTRO_SKIP_SECONDS &&
            currentTime > 30 &&
            remaining > 0 &&
            remaining <= OUTRO_SKIP_THRESHOLD_SECONDS &&
            store.isPlaying &&
            !store.scoreOverlay &&
            outroTriggeredQueueIdRef.current !== currentSong.queueId
          ) {
            outroTriggeredQueueIdRef.current = currentSong.queueId;
            try {
              player.pauseVideo();
            } catch {
              // Bỏ qua
            }
            store.finishCurrentSongWithScore();
          }
        }
      } catch {
        // Bỏ qua
      }
    }, 500);

    return () => window.clearInterval(timer);
  }, [currentSong]);

  // 7. Ghi nhận kích thước thực (chưa transform) trước khi đổi Fullscreen & chạy FLIP GPU 280ms
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    // Xóa transform cũ trước khi đo kích thước bố cục thật
    stage.style.transition = 'none';
    stage.style.transform = '';

    const last = stage.getBoundingClientRect();
    const layoutWidth = stage.clientWidth || last.width;
    const layoutHeight = stage.clientHeight || last.height;

    if (layoutWidth > 0 && layoutHeight > 0) {
      setStageSize((prev) =>
        Math.abs(prev.width - layoutWidth) >= 1 || Math.abs(prev.height - layoutHeight) >= 1
          ? { width: layoutWidth, height: layoutHeight }
          : prev,
      );
    }

    let clearTimer: number | null = null;

    if (prevFullscreenRef.current !== isFullscreen && lastRectRef.current) {
      const first = lastRectRef.current;

      if (last.width > 0 && last.height > 0 && first.width > 0 && first.height > 0) {
        // Quy đổi tọa độ màn hình về hệ tọa độ bên trong khung 1920x1080 đang được TvViewportScaler co giãn
        const parentScaleX = layoutWidth > 0 ? last.width / layoutWidth : 1;
        const parentScaleY = layoutHeight > 0 ? last.height / layoutHeight : 1;
        const dx = (first.left - last.left) / parentScaleX;
        const dy = (first.top - last.top) / parentScaleY;
        const sx = first.width / last.width;
        const sy = first.height / last.height;

        stage.style.transformOrigin = 'top left';
        stage.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(${sx}, ${sy})`;

        // Kích hoạt reflow 1 lần rồi trượt mượt bằng GPU transform trong đúng 280ms
        stage.getBoundingClientRect();
        stage.style.transition = `transform ${MOTION.videoZoom.durationMs}ms ${MOTION.videoZoom.easing}`;
        stage.style.transform = 'translate3d(0, 0, 0) scale(1, 1)';

        clearTimer = window.setTimeout(() => {
          stage.style.transition = '';
          stage.style.transform = '';
        }, MOTION.videoZoom.durationMs + 40);
      }
    }

    prevFullscreenRef.current = isFullscreen;
    lastRectRef.current = last;

    return () => {
      if (clearTimer !== null) {
        window.clearTimeout(clearTimer);
      }
    };
  }, [isFullscreen]);

  // Theo dõi kích thước bố cục thật (clientWidth/clientHeight — không bị ảnh hưởng bởi FLIP transform)
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const width = stage.clientWidth;
      const height = stage.clientHeight;
      if (width > 0 && height > 0) {
        setStageSize((prev) =>
          Math.abs(prev.width - width) >= 1 || Math.abs(prev.height - height) >= 1
            ? { width, height }
            : prev,
        );
      }
      if (!stage.style.transform) {
        lastRectRef.current = stage.getBoundingClientRect();
      }
    };

    measure();
    window.addEventListener('resize', measure);

    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(measure);
      observer.observe(stage);
    }

    return () => {
      window.removeEventListener('resize', measure);
      observer?.disconnect();
    };
  }, [isFullscreen]);

  // Khi phóng to Fullscreen, đảm bảo tiếp tục giữ chất lượng cao nhất
  useEffect(() => {
    if (isFullscreen && playerRef.current && isPlayerReadyRef.current) {
      requestBestQuality(playerRef.current);
    }
  }, [isFullscreen]);

  // 8. Nhắc nhỏ góc trên khi Fullscreen (opacity-60, tự ẩn sau 5 giây)
  useEffect(() => {
    if (!isFullscreen) {
      setShowFullscreenHint(false);
      return;
    }

    setShowFullscreenHint(true);
    const hideTimer = window.setTimeout(() => {
      setShowFullscreenHint(false);
    }, FULLSCREEN_HINT_DURATION_MS);

    return () => {
      window.clearTimeout(hideTimer);
    };
  }, [isFullscreen, currentSong?.queueId]);

  const showPauseOverlay = Boolean(
    currentSong && !scoreOverlay && (!isPlaying || ytState === 2),
  );
  const showLoadingCover = Boolean(
    currentSong && !scoreOverlay && isPlaying && !hasStartedCurrent,
  );
  const showIdleOverlay = !currentSong && !scoreOverlay;

  // Khung iframe luôn mang kích thước ảo Full HD 1920x1080 (+140px letterbox trên/dưới)
  // rồi thu nhỏ bằng GPU transform scale vừa khít khung stage:
  // -> YouTube ABR tự động phát độ phân giải cao nhất (1080p/4K) ngay cả ở chế độ Mini-player,
  // -> Khi bấm Thu phóng Fullscreen hình nét ngay tức thì không bị mờ 360p,
  // -> Toàn bộ thanh tiêu đề / Share / Xem sau / logo YouTube bị cắt sạch ngoài overflow-hidden!
  const virtualScale = Math.min(
    stageSize.width / VIRTUAL_WIDTH,
    stageSize.height / VIRTUAL_HEIGHT,
  );
  const offsetLeft = Math.round((stageSize.width - VIRTUAL_WIDTH * virtualScale) / 2);
  const offsetTop = Math.round((stageSize.height - VIRTUAL_HEIGHT * virtualScale) / 2);

  return (
    <div
      className={`sd-aspect-16-9 ${className}`}
      data-testid="clean-youtube-slot"
    >
      {/* Persistent stage container: KHÔNG unmount khi chuyển Mini <-> Fullscreen */}
      <div
        ref={stageRef}
        data-fullscreen={isFullscreen ? 'true' : 'false'}
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 w-full h-full bg-[#122B38] overflow-hidden select-none will-change-transform'
            : 'absolute inset-0 w-full h-full rounded-2xl bg-[#122B38] border border-surface overflow-hidden select-none will-change-transform'
        }
      >
        {/* Khung ảo Full HD 1920x1080 ép YouTube ABR chọn chất lượng cao nhất & ẩn 100% UI YouTube */}
        <div
          style={{
            width: `${VIRTUAL_WIDTH}px`,
            height: `${VIRTUAL_HEIGHT}px`,
            transform: `translate3d(${offsetLeft}px, ${offsetTop}px, 0) scale(${virtualScale})`,
            transformOrigin: 'top left',
            backfaceVisibility: 'hidden',
          }}
          className={`absolute top-0 left-0 overflow-hidden pointer-events-none ${
            showIdleOverlay ? 'invisible opacity-0' : 'visible opacity-100'
          }`}
        >
          <div
            ref={ytMountRef}
            style={{
              top: `-${VIRTUAL_LETTERBOX_PAD}px`,
              height: `${VIRTUAL_HEIGHT + VIRTUAL_LETTERBOX_PAD * 2}px`,
              width: `${VIRTUAL_WIDTH}px`,
            }}
            className="absolute left-0 pointer-events-none"
          />
        </div>

        {/* Lớp khiên trong suốt toàn khung chặn mọi tương tác chuột/focus làm lộ UI của YouTube */}
        <div
          className="absolute inset-0 z-10 bg-transparent"
          aria-hidden="true"
        />

        {/* Lớp che mượt khoảnh khắc chuyển bài / vừa nhấn phát tiếp (hiện gọn icon || khi vừa phát lại từ trạng thái dừng, không vòng tròn) */}
        <div
          className={`absolute inset-0 z-20 flex flex-col items-center justify-center space-y-3 px-6 text-center bg-[#122B38] transition-opacity duration-200 pointer-events-none ${
            showLoadingCover ? 'opacity-100' : 'opacity-0'
          }`}
        >
          {isResumingFromPause ? (
            <svg
              className={`${isFullscreen ? 'w-14 h-14' : 'w-10 h-10'} text-accent-primary drop-shadow-[0_2px_10px_rgba(61,245,223,0.4)]`}
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <rect x="6" y="4" width="4.5" height="16" rx="1.5" />
              <rect x="13.5" y="4" width="4.5" height="16" rx="1.5" />
            </svg>
          ) : (
            <>
              <span className="w-3 h-3 rounded-full bg-accent-primary animate-pulse" />
              <p className="text-tv-body text-ink-secondary">
                Đang mở bài hát...
              </p>
            </>
          )}
        </div>

        {/* Lớp phủ Tạm dừng (Custom Pause Overlay) — tối giản chỉ hiện icon tam giác ▶ nhỏ gọn, không vòng tròn ngoài */}
        <div
          data-testid="pause-overlay"
          className={`absolute inset-0 z-20 flex items-center justify-center bg-[#122B38]/92 transition-opacity duration-panel ease-panel ${
            showPauseOverlay
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <svg
            className={`${isFullscreen ? 'w-14 h-14' : 'w-10 h-10'} text-accent-primary drop-shadow-[0_2px_10px_rgba(61,245,223,0.4)]`}
            viewBox="0 0 24 24"
            fill="currentColor"
            aria-hidden="true"
          >
            <path d="M7 5.2a1 1 0 0 1 1.52-.85l10.8 6.8a1 1 0 0 1 0 1.7l-10.8 6.8A1 1 0 0 1 7 18.8V5.2z" />
          </svg>
        </div>

        {/* Lớp phủ chờ (Idle State) khi chưa có bài nào đang phát */}
        <div
          data-testid="idle-overlay"
          className={`absolute inset-0 z-20 flex flex-col items-center justify-center space-y-3 px-8 text-center bg-singdat-base transition-opacity duration-panel ease-panel ${
            showIdleOverlay
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none'
          }`}
        >
          <SingDatLogo size="lg" />
          <p className="text-tv-body text-ink-secondary max-w-xl">
            Chọn bài bên trái hoặc quét mã QR để bắt đầu hát
          </p>
        </div>

        {/* Lớp phủ KTV phía trên video (SingDat | Tiếp theo: ... | Mã QR) hiện cả Mini-player & Fullscreen */}
        {currentSong && !scoreOverlay && (
          <VideoTopHud isFullscreen={isFullscreen} />
        )}

        {/* Bảng chấm điểm tự động trong 5 giây sau khi hát xong rồi tự chuyển bài kế tiếp */}
        <KaraokeScoreOverlay
          scoreData={scoreOverlay}
          isFullscreen={isFullscreen}
        />

        {/* Nhắc siêu nhỏ mờ nhẹ góc dưới khi Fullscreen (opacity-60, tự ẩn sau 5 giây) */}
        {isFullscreen && currentSong && !scoreOverlay && (
          <div
            data-testid="fullscreen-hint"
            className={`absolute bottom-5 left-1/2 -translate-x-1/2 z-30 rounded-full bg-[#122B38]/80 border border-surface px-4 py-1.5 transition-opacity duration-panel ease-panel pointer-events-none ${
              showFullscreenHint ? 'opacity-60' : 'opacity-0'
            }`}
          >
            <span className="text-tv-caption text-ink-secondary">
              Nhấn Trở về để thu nhỏ
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
