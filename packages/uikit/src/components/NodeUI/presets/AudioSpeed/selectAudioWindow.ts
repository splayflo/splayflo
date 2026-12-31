import type { AudioRange } from "./types";

export function selectAudioWindow(
  trackDuration: number,
  videoDuration: number,
  start: number
): AudioRange | null {
  if (videoDuration <= 0 || trackDuration < videoDuration) {
    return null;
  }
  const inPoint = Math.min(trackDuration - videoDuration, Math.max(0, start));
  return { start: inPoint, end: inPoint + videoDuration };
}
