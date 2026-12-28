/**
 * Khai báo tối giản cho Samsung Tizen TV Web API & YouTube IFrame Player API.
 */

export interface TizenAudioControl {
  getVolume?: () => number;
  setVolume?: (volume: number) => void;
  setVolumeUp?: () => void;
  setVolumeDown?: () => void;
  isMute?: () => boolean;
  setMute?: (mute: boolean) => void;
}

export interface TizenTvInputDevice {
  registerKey?: (keyName: string) => void;
  unregisterKey?: (keyName: string) => void;
}

export interface YTPlayerInstance {
  loadVideoById(
    videoIdOrOptions:
      | string
      | {
          videoId: string;
          startSeconds?: number;
          suggestedQuality?: string;
        },
    startSeconds?: number,
    suggestedQuality?: string,
  ): void;
  cueVideoById(videoId: string, startSeconds?: number): void;
  playVideo(): void;
  pauseVideo(): void;
  stopVideo(): void;
  seekTo(seconds: number, allowSeekAhead?: boolean): void;
  setVolume(volume: number): void;
  getVolume(): number;
  mute(): void;
  unMute(): void;
  isMuted(): boolean;
  getCurrentTime(): number;
  getDuration(): number;
  getPlayerState(): number;
  getIframe(): HTMLIFrameElement;
  getAvailableQualityLevels?: () => string[];
  setPlaybackQuality?: (suggestedQuality: string) => void;
  setPlaybackQualityRange?: (minQuality: string, maxQuality?: string) => void;
  unloadModule?: (moduleName: string) => void;
  setOption?: (moduleName: string, option: string, value: unknown) => void;
  destroy(): void;
}

export interface YTPlayerOptions {
  width?: string | number;
  height?: string | number;
  videoId?: string;
  playerVars?: Record<string, string | number | undefined>;
  events?: {
    onReady?: (event: { target: YTPlayerInstance }) => void;
    onStateChange?: (event: { target: YTPlayerInstance; data: number }) => void;
    onError?: (event: { target: YTPlayerInstance; data: number }) => void;
  };
}

export interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: YTPlayerOptions,
  ) => YTPlayerInstance;
  PlayerState: {
    UNSTARTED: -1;
    ENDED: 0;
    PLAYING: 1;
    PAUSED: 2;
    BUFFERING: 3;
    CUED: 5;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    tizen?: {
      tvaudiocontrol?: TizenAudioControl;
      tvinputdevice?: TizenTvInputDevice;
    };
  }
}
