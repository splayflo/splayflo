import type { CanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { GROUP_KIND } from "@/nodes/group/constants";

/**
 * Whether the canvas draws a temporary group around the selection. Groups
 * have one level, so a selection that holds a frame, or a node inside a frame,
 * gets none: it could never become a group. While a marquee sweeps, the
 * selection changes every frame, and a box that followed it would flicker.
 */
export function shouldShowSelectionGroup(input: {
  selected: readonly { kind: string | undefined; parentId?: string }[];
  marqueeActive: boolean;
  writerStatus: CanvasWriterStatus;
}): boolean {
  if (input.writerStatus !== "owner" || input.marqueeActive) {
    return false;
  }
  if (input.selected.length < 2) {
    return false;
  }
  return input.selected.every(
    (node) => node.kind !== GROUP_KIND && node.parentId === undefined
  );
}
