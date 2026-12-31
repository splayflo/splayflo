import { FRAME_PRESETS } from "@/components/Compositor/constants";
import type {
  CompositionScene,
  ListedMark,
} from "@/components/Compositor/types";
import { boxOverlapsFrame } from "./boxOverlapsFrame";
import { flattenNote } from "./flattenNote";
import { markPath } from "./markPath";
import { markPositionBox } from "./markPositionBox";
import { pathEntryPoint } from "./pathEntryPoint";

/**
 * The marks Directions list, in number order. A mark is listed when it is
 * shown, has a note and has something inside the frame: its box overlaps the
 * frame, and for an arrow or a stroke its path reaches the frame too (a
 * diagonal line can pass beside a frame corner that its box covers). Numbers
 * follow the order marks were added (`added`), never the stack: marks without
 * it come first, in stack order, and a tie (two devices adding at once) falls
 * back to stack order.
 */
export function listedMarks(scene: CompositionScene): ListedMark[] {
  const frame = FRAME_PRESETS[scene.frame];
  const ordered = scene.marks
    .map((mark, index) => ({ mark, index }))
    .sort(
      (a, b) => (a.mark.added ?? 0) - (b.mark.added ?? 0) || a.index - b.index
    );
  const listed: ListedMark[] = [];
  for (const { mark } of ordered) {
    const path = markPath(mark);
    if (
      !mark.hidden &&
      flattenNote(mark.note) !== "" &&
      boxOverlapsFrame(markPositionBox(mark), frame) &&
      (path === undefined || pathEntryPoint(path, frame) !== undefined)
    ) {
      listed.push({ mark, number: listed.length + 1 });
    }
  }
  return listed;
}
