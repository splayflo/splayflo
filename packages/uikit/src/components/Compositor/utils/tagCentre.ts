import { TAG_DIAMETER } from "@/components/Compositor/constants";
import type {
  CompositionMark,
  CompositionPoint,
  FrameSize,
} from "@/components/Compositor/types";
import { markAnchor } from "./markAnchor";
import { markPath } from "./markPath";
import { pathEntryPoint } from "./pathEntryPoint";

/**
 * Where a listed mark's tag sits: where the mark can be seen. An arrow or a
 * stroke whose start is off-frame is tagged where its path enters the frame;
 * any other mark at its anchor. Then clamped so the whole disc is inside.
 */
export function tagCentre(
  mark: CompositionMark,
  frame: FrameSize
): CompositionPoint {
  const radius = TAG_DIAMETER / 2;
  const path = markPath(mark);
  const anchor =
    (path ? pathEntryPoint(path, frame) : undefined) ?? markAnchor(mark);
  return {
    x: Math.min(frame.width - radius, Math.max(radius, anchor.x)),
    y: Math.min(frame.height - radius, Math.max(radius, anchor.y)),
  };
}
