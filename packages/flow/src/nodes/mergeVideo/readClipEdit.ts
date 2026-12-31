import { isRecord } from "@/utils/isRecord";
import { EDIT_EASING, EDIT_SPEED_LIMITS } from "./constants";
import type { ClipEdit, SpeedPoint } from "./types";

const frameIndex = (value: unknown): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value >= 0;

/** Read canvas settings before they enter the frame clock or the render key. */
export function readClipEdit(value: unknown): ClipEdit {
  const data = isRecord(value) ? value : {};
  const points = new Map<number, SpeedPoint>();
  if (Array.isArray(data.points)) {
    for (const point of data.points) {
      if (
        isRecord(point) &&
        frameIndex(point.frame) &&
        typeof point.speed === "number" &&
        Number.isFinite(point.speed) &&
        point.speed >= EDIT_SPEED_LIMITS.min &&
        point.speed <= EDIT_SPEED_LIMITS.max &&
        (point.easing === EDIT_EASING.linear ||
          point.easing === EDIT_EASING.smooth)
      ) {
        points.set(point.frame, {
          frame: point.frame,
          speed: point.speed,
          easing: point.easing,
        });
      }
    }
  }
  return {
    ...(data.audioMuted === true && { audioMuted: true }),
    ...(typeof data.audioOffset === "number" &&
      Number.isSafeInteger(data.audioOffset) &&
      data.audioOffset !== 0 && { audioOffset: data.audioOffset }),
    head: frameIndex(data.head) ? data.head : 0,
    tail: frameIndex(data.tail) ? data.tail : 0,
    points: [...points.values()].sort((a, b) => a.frame - b.frame),
  };
}
