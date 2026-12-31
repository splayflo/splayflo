import type { VideoMediaRef } from "./types";

/** "15.4 s · 768×1344 · 38.7 MB": what the joined video is. */
export function describeMergedVideo(video: VideoMediaRef): string {
  const duration =
    video.durationMs < 1000
      ? `${Math.round(video.durationMs)} ms`
      : `${(video.durationMs / 1000).toFixed(1)} s`;
  const size =
    video.size < 1000
      ? `${video.size} B`
      : video.size < 1_000_000
        ? `${(video.size / 1000).toFixed(1)} kB`
        : `${(video.size / 1_000_000).toFixed(1)} MB`;
  return `${duration} · ${video.width}×${video.height} · ${size}`;
}
