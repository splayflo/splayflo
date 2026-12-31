import type { DragWire, DragWireContext } from "@/registry/types";

/**
 * A Depth Light pulled out of a node's output. A node fed one image is read as
 * photo in, depth map out: its output goes to Depth map and the photo to
 * Picture. Fed several images, its output goes to Depth map and Picture waits
 * for the person. Fed none, its image is the picture. Nothing is read from
 * the pixels; the card's swap button fixes a wrong guess.
 */
export function wireDepthLightFromDrag(
  drag: DragWireContext,
  handles: { pictureHandle: string; depthHandle: string }
): DragWire[] {
  const pulled = {
    source: drag.from.nodeId,
    sourceHandle: drag.from.handle,
  };
  const images = drag.wiresIntoFrom.filter((wire) => wire.datatype === "image");
  if (images.length === 0) {
    return [{ ...pulled, targetHandle: handles.pictureHandle }];
  }
  const wires: DragWire[] = [{ ...pulled, targetHandle: handles.depthHandle }];
  const [only] = images;
  if (only && images.length === 1) {
    wires.push({
      source: only.source,
      sourceHandle: only.sourceHandle,
      targetHandle: handles.pictureHandle,
    });
  }
  return wires;
}
