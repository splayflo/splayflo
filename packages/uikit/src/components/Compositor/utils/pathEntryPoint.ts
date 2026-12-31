import type {
  CompositionPoint,
  FrameSize,
} from "@/components/Compositor/types";
import { segmentEntryPoint } from "./segmentEntryPoint";

/** The first point of a path inside the frame, walking from its start. */
export function pathEntryPoint(
  points: readonly CompositionPoint[],
  frame: FrameSize
): CompositionPoint | undefined {
  const [start] = points;
  if (!start) {
    return undefined;
  }
  if (points.length === 1) {
    return segmentEntryPoint(start, start, frame);
  }
  for (let index = 1; index < points.length; index += 1) {
    const from = points[index - 1];
    const to = points[index];
    const entry = from && to ? segmentEntryPoint(from, to, frame) : undefined;
    if (entry) {
      return entry;
    }
  }
  return undefined;
}
