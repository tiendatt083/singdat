import { create } from 'zustand';
import {
  MOTION,
  type Category,
  type QueueItem,
  type Song,
} from '@singdat/shared';

export type RightPanelMode = 'keyboard' | 'queue';
export type ConnectionStatus = 'connecting' | 'online' | 'offline';
export type ToastTone = 'info' | 'success' | 'priority' | 'warning';

export interface ToastMessage {
  id: number;
  text: string;
  tone: ToastTone;
}

export interface KaraokeScoreData {
  id: number;
  songTitle: string;
  score: number;
  rank: string;
  subtitle: string;
  nextSongTitle: string | null;
  durationMs: number;
}

interface PersistedTvData {
  queue: QueueItem[];
  volume: number;
}

const STORAGE_KEY = 'singdat_tv_master_v1';
const DEFAULT_VOLUME = 100;
const SCORE_DISPLAY_MS = 5000;

let toastCounter = 0;
let toastAutoHideTimer: number | null = null;
let scoreCounter = 0;
let scoreAdvanceTimer: number | null = null;

function generateKaraokeScore(): {
  score: number;
  rank: string;
  subtitle: string;
} {
  // Tạo điểm vui vẻ từ 86..100 (ưu tiên dải 91..100 để tạo không khí hát gia đình hào hứng)
  const roll = Math.random();
  const score =
    roll < 0.15
      ? 98 + Math.floor(Math.random() * 3) // 98-100
      : roll < 0.55
        ? 93 + Math.floor(Math.random() * 5) // 93-97
        : roll < 0.85
          ? 89 + Math.floor(Math.random() * 4) // 89-92
          : 86 + Math.floor(Math.random() * 3); // 86-88

  if (score >= 98) {
    return {
      score,
      rank: 'GIỌNG CA VÀNG!',
      subtitle: 'Xuất sắc như ca sĩ phòng thu!',
    };
  }
  if (score >= 93) {
    return {
      score,
      rank: 'QUÁ TUYỆT VỜI!',
      subtitle: 'Giọng hát truyền cảm, cả nhà vỗ tay!',
    };
  }
  if (score >= 89) {
    return {
      score,
      rank: 'RẤT HAY!',
      subtitle: 'Hát chuẩn nhịp, làm thêm bài nữa nhé!',
    };
  }
  return {
    score,
    rank: 'ẤN TƯỢNG!',
    subtitle: 'Tinh thần karaoke hết mình!',
  };
}

function clampVolume(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function generateQueueId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `q_${crypto.randomUUID().slice(0, 10)}`;
  }
  return `q_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isValidQueueItem(item: unknown): item is QueueItem {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<QueueItem>;
  return (
    typeof candidate.queueId === 'string' &&
    Boolean(candidate.song) &&
    typeof candidate.song?.videoId === 'string' &&
    typeof candidate.song?.title === 'string'
  );
}

function readPersistedData(): PersistedTvData {
  if (typeof window === 'undefined') {
    return { queue: [], volume: DEFAULT_VOLUME };
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { queue: [], volume: DEFAULT_VOLUME };

    const parsed = JSON.parse(raw) as Partial<PersistedTvData>;
    const queue = Array.isArray(parsed.queue)
      ? parsed.queue.filter(isValidQueueItem)
      : [];

    // Luôn giữ âm lượng YouTube trên TV = 100% (âm lượng chỉnh bằng loa Tivi, tránh bị kẹt mức nhỏ từ bản cũ)
    return { queue, volume: DEFAULT_VOLUME };
  } catch {
    return { queue: [], volume: DEFAULT_VOLUME };
  }
}

function persistTvData(queue: QueueItem[], volume: number): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedTvData = { queue, volume };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Bỏ qua nếu bộ nhớ cục bộ của Smart TV bị giới hạn
  }
}

/**
 * Điều chỉnh âm lượng hệ thống TV Samsung Tizen nếu đang chạy trên TV thật.
 * Bọc try/catch an toàn tuyệt đối để không gây lỗi trên trình duyệt thường.
 */
function syncTizenSystemVolume(targetVolume: number, delta?: number): void {
  if (typeof window === 'undefined') return;
  try {
    const audio = window.tizen?.tvaudiocontrol;
    if (!audio) return;

    if (typeof audio.setVolume === 'function') {
      audio.setVolume(targetVolume);
    } else if (typeof delta === 'number' && delta > 0 && typeof audio.setVolumeUp === 'function') {
      audio.setVolumeUp();
    } else if (typeof delta === 'number' && delta < 0 && typeof audio.setVolumeDown === 'function') {
      audio.setVolumeDown();
    }
  } catch {
    // Fallback sang âm lượng của YouTube Player
  }
}

export interface EnqueueOptions {
  queueId?: string;
  addedBy?: string;
  addedByClientId?: string;
  priority?: boolean;
}

export interface KaraokeMasterState {
  // Playback & Queue (Master trên TV)
  currentSong: QueueItem | null;
  queue: QueueItem[];
  history: QueueItem[];
  isPlaying: boolean;
  volume: number;
  isFullscreen: boolean;
  currentTime: number;
  duration: number;
  replayNonce: number;

  // UI & Search state
  activeCategory: Category;
  searchQuery: string;
  committedSearchQuery: string;
  rightPanelMode: RightPanelMode;
  grabbedQueueId: string | null;
  isQrModalOpen: boolean;
  toastMessage: ToastMessage | null;
  scoreOverlay: KaraokeScoreData | null;

  // Trạng thái kết nối phòng Socket.IO (được cập nhật bởi tvSocketBridge)
  roomCode: string | null;
  connectionStatus: ConnectionStatus;
  connectedDevicesCount: number;

  // Actions chuẩn
  enqueueSong: (song: Song, options?: EnqueueOptions) => QueueItem;
  prioritizeSong: (queueId: string) => void;
  playQueueItemNow: (queueId: string) => void;
  moveQueueItem: (queueId: string, toIndex: number) => void;
  removeFromQueue: (queueId: string) => void;
  clearQueue: () => void;
  setGrabbedQueueId: (queueId: string | null) => void;
  nextSong: () => void;
  finishCurrentSongWithScore: () => void;
  dismissScoreAndAdvance: () => void;
  togglePlay: (force?: boolean) => void;
  replaySong: () => void;
  changeVolume: (delta: number) => void;
  setVolume: (volume: number) => void;
  toggleFullscreen: (force?: boolean) => void;
  toggleQueuePanel: (mode?: RightPanelMode) => void;

  // Setters hỗ trợ player, search, toast & socket bridge
  setActiveCategory: (category: Category) => void;
  setSearchQuery: (query: string) => void;
  submitSearch: (query: string) => void;
  setQrModalOpen: (open: boolean) => void;
  setPlaybackProgress: (currentTime: number, duration: number) => void;
  showToast: (text: string, tone?: ToastTone) => void;
  clearToast: () => void;
  setConnectionInfo: (info: {
    roomCode?: string | null;
    connectionStatus?: ConnectionStatus;
    connectedDevicesCount?: number;
  }) => void;
}

const initialPersisted = readPersistedData();

export const useKaraokeStore = create<KaraokeMasterState>((set, get) => {
  const triggerToast = (text: string, tone: ToastTone = 'success') => {
    toastCounter += 1;
    const nextId = toastCounter;

    if (typeof window !== 'undefined' && toastAutoHideTimer !== null) {
      window.clearTimeout(toastAutoHideTimer);
      toastAutoHideTimer = null;
    }

    set({ toastMessage: { id: nextId, text, tone } });

    if (typeof window !== 'undefined') {
      toastAutoHideTimer = window.setTimeout(() => {
        if (get().toastMessage?.id === nextId) {
          set({ toastMessage: null });
        }
        toastAutoHideTimer = null;
      }, MOTION.toast.autoHideMs);
    }
  };

  const clearScoreTimer = () => {
    if (typeof window !== 'undefined' && scoreAdvanceTimer !== null) {
      window.clearTimeout(scoreAdvanceTimer);
      scoreAdvanceTimer = null;
    }
  };

  return {
    currentSong: null,
    queue: initialPersisted.queue,
    history: [],
    isPlaying: false,
    volume: initialPersisted.volume,
    isFullscreen: false,
    currentTime: 0,
    duration: 0,
    replayNonce: 0,

    activeCategory: 'karaoke',
    searchQuery: '',
    committedSearchQuery: '',
    rightPanelMode: 'keyboard',
    grabbedQueueId: null,
    isQrModalOpen: false,
    toastMessage: null,
    scoreOverlay: null,

    roomCode: null,
    connectionStatus: 'offline',
    connectedDevicesCount: 0,

    enqueueSong: (song, options) => {
      const item: QueueItem = {
        queueId: options?.queueId?.trim() || generateQueueId(),
        song,
        addedBy: options?.addedBy?.trim() || 'Smart TV',
        addedByClientId: options?.addedByClientId?.trim() || 'tv_local',
        addedAt: Date.now(),
        priority: Boolean(options?.priority),
      };

      const state = get();
      if (!state.currentSong) {
        set({
          currentSong: item,
          isPlaying: true,
          currentTime: 0,
          duration: 0,
        });
        triggerToast(`Đã thêm: ${song.title}`, 'success');
        return item;
      }

      const nextQueue = item.priority
        ? [item, ...state.queue]
        : [...state.queue, item];

      set({ queue: nextQueue });
      persistTvData(nextQueue, state.volume);
      triggerToast(
        item.priority
          ? `Đã ưu tiên: ${song.title}`
          : `Đã thêm: ${song.title}`,
        item.priority ? 'priority' : 'success',
      );
      return item;
    },

    prioritizeSong: (queueId) => {
      const state = get();
      const index = state.queue.findIndex((entry) => entry.queueId === queueId);
      if (index === -1) return;

      const target = state.queue[index];
      if (!target) return;

      const prioritized: QueueItem = { ...target, priority: true };
      const nextQueue = [
        prioritized,
        ...state.queue.slice(0, index),
        ...state.queue.slice(index + 1),
      ];

      set({
        queue: nextQueue,
        grabbedQueueId: state.grabbedQueueId === queueId ? null : state.grabbedQueueId,
      });
      persistTvData(nextQueue, state.volume);
      triggerToast(`Đã ưu tiên: ${prioritized.song.title}`, 'priority');
    },

    playQueueItemNow: (queueId) => {
      clearScoreTimer();
      const state = get();
      const index = state.queue.findIndex((entry) => entry.queueId === queueId);
      if (index === -1) return;

      const target = state.queue[index];
      if (!target) return;

      const nextQueue = [
        ...state.queue.slice(0, index),
        ...state.queue.slice(index + 1),
      ];
      const nextHistory = state.currentSong
        ? [state.currentSong, ...state.history].slice(0, 50)
        : state.history;

      set({
        currentSong: target,
        queue: nextQueue,
        history: nextHistory,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
        scoreOverlay: null,
        grabbedQueueId: state.grabbedQueueId === queueId ? null : state.grabbedQueueId,
      });
      persistTvData(nextQueue, state.volume);
      triggerToast(`Đang phát: ${target.song.title}`, 'success');
    },

    moveQueueItem: (queueId, toIndex) => {
      const state = get();
      const fromIndex = state.queue.findIndex((entry) => entry.queueId === queueId);
      if (fromIndex === -1) return;

      const clampedTo = Math.max(0, Math.min(state.queue.length - 1, Math.floor(toIndex)));
      if (fromIndex === clampedTo) return;

      const nextQueue = [...state.queue];
      const [moved] = nextQueue.splice(fromIndex, 1);
      if (!moved) return;
      nextQueue.splice(clampedTo, 0, moved);

      set({ queue: nextQueue });
      persistTvData(nextQueue, state.volume);
    },

    removeFromQueue: (queueId) => {
      const state = get();
      const target = state.queue.find((entry) => entry.queueId === queueId);
      if (!target) return;

      const nextQueue = state.queue.filter((entry) => entry.queueId !== queueId);
      set({
        queue: nextQueue,
        grabbedQueueId: state.grabbedQueueId === queueId ? null : state.grabbedQueueId,
      });
      persistTvData(nextQueue, state.volume);
      triggerToast(`Đã xóa: ${target.song.title}`, 'info');
    },

    clearQueue: () => {
      const state = get();
      set({ queue: [], grabbedQueueId: null });
      persistTvData([], state.volume);
      triggerToast('Đã xóa toàn bộ hàng chờ', 'info');
    },

    setGrabbedQueueId: (grabbedQueueId) => set({ grabbedQueueId }),

    nextSong: () => {
      clearScoreTimer();
      const state = get();
      const nextHistory = state.currentSong
        ? [state.currentSong, ...state.history].slice(0, 50)
        : state.history;

      const [upcoming, ...remaining] = state.queue;
      if (!upcoming) {
        set({
          currentSong: null,
          queue: [],
          history: nextHistory,
          isPlaying: false,
          currentTime: 0,
          duration: 0,
          scoreOverlay: null,
        });
        persistTvData([], state.volume);
        return;
      }

      set({
        currentSong: upcoming,
        queue: remaining,
        history: nextHistory,
        isPlaying: true,
        currentTime: 0,
        duration: 0,
        scoreOverlay: null,
      });
      persistTvData(remaining, state.volume);
    },

    finishCurrentSongWithScore: () => {
      const state = get();
      // Tránh kích hoạt trùng nếu đang hiện bảng chấm điểm rồi
      if (!state.currentSong || state.scoreOverlay) return;

      clearScoreTimer();
      scoreCounter += 1;
      const scoreId = scoreCounter;
      const { score, rank, subtitle } = generateKaraokeScore();
      const nextSongTitle = state.queue[0]?.song.title ?? null;

      set({
        isPlaying: false,
        scoreOverlay: {
          id: scoreId,
          songTitle: state.currentSong.song.title,
          score,
          rank,
          subtitle,
          nextSongTitle,
          durationMs: SCORE_DISPLAY_MS,
        },
      });

      if (typeof window !== 'undefined') {
        scoreAdvanceTimer = window.setTimeout(() => {
          scoreAdvanceTimer = null;
          if (get().scoreOverlay?.id === scoreId) {
            get().nextSong();
          }
        }, SCORE_DISPLAY_MS);
      }
    },

    dismissScoreAndAdvance: () => {
      clearScoreTimer();
      get().nextSong();
    },

    togglePlay: (force) => {
      const state = get();
      if (!state.currentSong) {
        // Nếu đang trống nhưng có bài trong hàng đợi lưu từ trước -> phát bài đầu tiên
        if (state.queue.length > 0 && force !== false) {
          get().nextSong();
        }
        return;
      }

      const nextPlaying =
        typeof force === 'boolean' ? force : !state.isPlaying;
      set({ isPlaying: nextPlaying });
    },

    replaySong: () => {
      clearScoreTimer();
      const state = get();
      if (!state.currentSong) return;

      set({
        currentTime: 0,
        isPlaying: true,
        scoreOverlay: null,
        replayNonce: state.replayNonce + 1,
      });
      triggerToast(`Hát lại: ${state.currentSong.song.title}`, 'info');
    },

    changeVolume: (delta) => {
      const state = get();
      const step = delta === 0 ? 0 : delta;
      const nextVolume = clampVolume(state.volume + step);
      syncTizenSystemVolume(nextVolume, step);
      set({ volume: nextVolume });
      persistTvData(state.queue, nextVolume);
    },

    setVolume: (volume) => {
      const state = get();
      const nextVolume = clampVolume(volume);
      syncTizenSystemVolume(nextVolume);
      set({ volume: nextVolume });
      persistTvData(state.queue, nextVolume);
    },

    toggleFullscreen: (force) => {
      const state = get();
      const nextFullscreen =
        typeof force === 'boolean' ? force : !state.isFullscreen;
      if (nextFullscreen !== state.isFullscreen) {
        set({ isFullscreen: nextFullscreen });
      }
    },

    toggleQueuePanel: (mode) => {
      const state = get();
      const nextMode: RightPanelMode =
        mode ?? (state.rightPanelMode === 'keyboard' ? 'queue' : 'keyboard');
      set({
        rightPanelMode: nextMode,
        grabbedQueueId: nextMode === 'queue' ? state.grabbedQueueId : null,
      });
    },

    setActiveCategory: (activeCategory) => set({ activeCategory }),
    setSearchQuery: (searchQuery) =>
      set({ searchQuery, committedSearchQuery: '' }),
    submitSearch: (query) => {
      const cleaned = query.trim();
      set({ searchQuery: cleaned, committedSearchQuery: cleaned });
    },
    setQrModalOpen: (isQrModalOpen) => set({ isQrModalOpen }),
    setPlaybackProgress: (currentTime, duration) => {
      const prev = get();
      const safeTime = Math.max(0, currentTime);
      const safeDuration = Math.max(0, duration);
      if (
        Math.abs(prev.currentTime - safeTime) >= 0.25 ||
        Math.abs(prev.duration - safeDuration) >= 0.5
      ) {
        set({ currentTime: safeTime, duration: safeDuration });
      }
    },

    showToast: (text, tone = 'info') => triggerToast(text, tone),
    clearToast: () => {
      if (typeof window !== 'undefined' && toastAutoHideTimer !== null) {
        window.clearTimeout(toastAutoHideTimer);
        toastAutoHideTimer = null;
      }
      set({ toastMessage: null });
    },

    setConnectionInfo: (info) =>
      set((state) => ({
        roomCode: info.roomCode !== undefined ? info.roomCode : state.roomCode,
        connectionStatus:
          info.connectionStatus !== undefined
            ? info.connectionStatus
            : state.connectionStatus,
        connectedDevicesCount:
          info.connectedDevicesCount !== undefined
            ? info.connectedDevicesCount
            : state.connectedDevicesCount,
      })),
  };
});
