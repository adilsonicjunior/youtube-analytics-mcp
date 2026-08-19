import type { youtube_v3 } from "googleapis";
import { parseIso8601DurationToSeconds } from "../utils/duration.js";

export interface VideoMetadata {
  id: string;
  title: string;
  publishedAt: string;
  durationSeconds: number;
  thumbnailUrl?: string;
  tags?: string[];
}

export type VideoType = "all" | "long_form" | "short";

// YouTube expanded the Shorts duration limit to 3 minutes in 2024.
const SHORT_MAX_DURATION_SECONDS = 180;

export interface ListVideosOptions {
  limit?: number;
  publishedAfter?: string;
  publishedBefore?: string;
  type?: VideoType;
}

export class VideoService {
  constructor(private readonly youtube: youtube_v3.Youtube) {}

  async listVideos(uploadsPlaylistId: string, options: ListVideosOptions = {}): Promise<VideoMetadata[]> {
    const limit = options.limit ?? 20;
    const needsFilter = Boolean(options.publishedAfter || options.publishedBefore || (options.type && options.type !== "all"));
    const poolSize = needsFilter ? Math.max(limit * 5, 200) : limit;

    const ids = await this.listUploadedVideoIds(uploadsPlaylistId, poolSize);
    let videos = await this.fetchVideoMetadata(ids);

    if (options.publishedAfter) {
      videos = videos.filter((v) => v.publishedAt >= options.publishedAfter!);
    }
    if (options.publishedBefore) {
      const cutoff = `${options.publishedBefore}T23:59:59Z`;
      videos = videos.filter((v) => v.publishedAt <= cutoff);
    }
    if (options.type === "short") {
      videos = videos.filter((v) => v.durationSeconds <= SHORT_MAX_DURATION_SECONDS);
    } else if (options.type === "long_form") {
      videos = videos.filter((v) => v.durationSeconds > SHORT_MAX_DURATION_SECONDS);
    }

    return videos.slice(0, limit);
  }

  async getVideoById(id: string): Promise<VideoMetadata | null> {
    const [video] = await this.fetchVideoMetadata([id]);
    return video ?? null;
  }

  async getVideosByIds(ids: string[]): Promise<VideoMetadata[]> {
    return this.fetchVideoMetadata(ids);
  }

  private async listUploadedVideoIds(playlistId: string, limit: number): Promise<string[]> {
    const ids: string[] = [];
    let pageToken: string | undefined;

    do {
      const res = await this.youtube.playlistItems.list({
        part: ["contentDetails"],
        playlistId,
        maxResults: Math.min(50, limit - ids.length),
        pageToken,
      });

      for (const item of res.data.items ?? []) {
        if (item.contentDetails?.videoId) {
          ids.push(item.contentDetails.videoId);
        }
      }

      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken && ids.length < limit);

    return ids.slice(0, limit);
  }

  private async fetchVideoMetadata(ids: string[]): Promise<VideoMetadata[]> {
    const byId = new Map<string, VideoMetadata>();

    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50);
      const res = await this.youtube.videos.list({
        part: ["snippet", "contentDetails"],
        id: batch,
      });

      for (const item of res.data.items ?? []) {
        if (!item.id || !item.snippet?.title || !item.snippet.publishedAt || !item.contentDetails?.duration) {
          continue;
        }

        byId.set(item.id, {
          id: item.id,
          title: item.snippet.title,
          publishedAt: item.snippet.publishedAt,
          durationSeconds: parseIso8601DurationToSeconds(item.contentDetails.duration),
          thumbnailUrl: item.snippet.thumbnails?.high?.url ?? item.snippet.thumbnails?.default?.url ?? undefined,
          tags: item.snippet.tags ?? undefined,
        });
      }
    }

    return ids.map((id) => byId.get(id)).filter((video): video is VideoMetadata => video !== undefined);
  }
}
