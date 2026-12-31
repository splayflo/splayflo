import type { TrimMediaKind } from "./TrimCard";
import type { TrimRange } from "./TrimStoryTimeline";

export function trimRange(
  kind: TrimMediaKind,
  duration: number,
  saved: TrimRange | null
): TrimRange | null {
  const step = kind === "audio" ? 0.001 : 0.01;
  if (!Number.isFinite(duration) || duration <= step) {
    return null;
  }
  const start = Math.max(0, Math.min(saved?.[0] ?? 0, duration - step));
  const end = Math.min(
    duration,
    Math.max(start + step, saved?.[1] ?? duration)
  );
  return [start, end];
}
