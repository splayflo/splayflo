import type { DragWire, DragWireContext } from "@splayflo/flow";
import {
  DEPTH_PREVIEW_DEPTH_HANDLE,
  DEPTH_PREVIEW_ORIGINAL_HANDLE,
} from "@/components/Flow/constants";

/**
 * A Depth Preview pulled out of a node's output. A node fed one image is
 * read as photo in, depth map out: its output goes to Depth and the photo to
 * Original. Fed several images, its output goes to Depth and Original waits
 * for the person. Fed none, its image is the original. Nothing is read from
 * the pixels; the card's swap button fixes a wrong guess.
 */
export function wireDepthPreviewFromDrag(drag: DragWireContext): DragWire[] {
  const pulled = {
    source: drag.from.nodeId,
    sourceHandle: drag.from.handle,
  };
  const images = drag.wiresIntoFrom.filter((wire) => wire.datatype === "image");
  if (images.length === 0) {
    return [{ ...pulled, targetHandle: DEPTH_PREVIEW_ORIGINAL_HANDLE }];
  }
  const wires: DragWire[] = [
    { ...pulled, targetHandle: DEPTH_PREVIEW_DEPTH_HANDLE },
  ];
  const [only] = images;
  if (only && images.length === 1) {
    wires.push({
      source: only.source,
      sourceHandle: only.sourceHandle,
      targetHandle: DEPTH_PREVIEW_ORIGINAL_HANDLE,
    });
  }
  return wires;
}
