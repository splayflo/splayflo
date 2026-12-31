import type {
  CompositionMark,
  CompositionPoint,
  FrameSize,
} from "@/components/Compositor/types";
import { markPositionBox } from "./markPositionBox";

export function markCellPoint(
  mark: CompositionMark,
  frame: FrameSize
): CompositionPoint {
  const box = markPositionBox(mark);
  const minX = Math.max(0, box.minX);
  const maxX = Math.min(frame.width, box.maxX);
  const minY = Math.max(0, box.minY);
  const maxY = Math.min(frame.height, box.maxY);
  return { x: (minX + maxX) / 2, y: (minY + maxY) / 2 };
}
