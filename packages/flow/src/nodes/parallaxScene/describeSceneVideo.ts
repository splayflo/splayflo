import type { VideoMediaRef } from "./types";

/** The output row's words: "Not rendered yet", "Rendering… 120 of 210 frames", or what the render is, with "· out of date" after a change. */
export function describeSceneVideo({
  media,
  progress,
  current,
  fps,
}: {
  media: VideoMediaRef | null;
  progress: { done: number; total: number } | null;
  current: boolean;
  fps: number;
}): string {
  if (progress) {
    return `Rendering… ${progress.done} of ${progress.total} frames`;
  }
  if (!media) {
    return "Not rendered yet";
  }
  const seconds = (media.durationMs / 1000).toFixed(1);
  const megabytes = (media.size / 1_000_000).toFixed(1);
  const size = `${media.width}×${media.height}`;
  return current
    ? `${seconds} s · ${size} · ${fps} fps · ${megabytes} MB`
    : `${seconds} s · ${size} · ${megabytes} MB · out of date`;
}
