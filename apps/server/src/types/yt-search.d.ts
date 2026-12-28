declare module 'yt-search' {
  export interface YtSearchVideoResult {
    type?: string;
    videoId: string;
    url?: string;
    title: string;
    description?: string;
    image?: string;
    thumbnail?: string;
    seconds: number;
    timestamp?: string;
    views?: number;
    author?: {
      name?: string;
      url?: string;
    };
  }

  export interface YtSearchResult {
    videos: YtSearchVideoResult[];
  }

  export default function yts(query: string): Promise<YtSearchResult>;
}
