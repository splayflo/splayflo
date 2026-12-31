import type { Rect, XYPosition } from "@xyflow/react";
import {
  MEDIA_NODE_RESIZE_MAX_HEIGHT_PX,
  MEDIA_NODE_RESIZE_MAX_WIDTH_PX,
  MEDIA_NODE_RESIZE_MIN_WIDTH_PX,
} from "./MediaNode.tokens";

export type MediaCorner =
  | "top-left"
  | "top-right"
  | "bottom-left"
  | "bottom-right";

export function resizeMediaCorner(
  start: Rect,
  corner: MediaCorner,
  delta: XYPosition,
  ratio: number,
  header: number,
  minPreview: number
): Rect {
  const left = corner.endsWith("left");
  const top = corner.startsWith("top");
  const dx = left ? -delta.x : delta.x;
  const dy = top ? -delta.y : delta.y;
  // Project the pointer onto the media diagonal through the fixed corner.
  // Never scale the header. Clamp the scale once, so hitting either limit
  // stops both axes. Extreme formats may still need room for the controls.
  const maxHeight = MEDIA_NODE_RESIZE_MAX_HEIGHT_PX - header;
  const maxWidth = Math.min(MEDIA_NODE_RESIZE_MAX_WIDTH_PX, maxHeight * ratio);
  const minWidth = Math.max(MEDIA_NODE_RESIZE_MIN_WIDTH_PX, minPreview * ratio);
  // A prior edge drag may have left empty space. Start with the visible media.
  const visible = Math.min(start.width, (start.height - header) * ratio);
  const projected = visible + ((dx * ratio + dy) * ratio) / (ratio * ratio + 1);
  // If the preview already has padding at a minimum, keep its other axis
  // free. A panorama or tall strip should not jump to clear the padding.
  const floor =
    minWidth <= maxWidth && visible >= minWidth - 1
      ? minWidth
      : Math.min(MEDIA_NODE_RESIZE_MIN_WIDTH_PX, minPreview * ratio);
  const fitted = Math.min(maxWidth, Math.max(floor, projected));
  const width = Math.max(MEDIA_NODE_RESIZE_MIN_WIDTH_PX, Math.round(fitted));
  const height = header + Math.max(minPreview, Math.round(fitted / ratio));
  return {
    x: start.x + (left ? start.width - width : 0),
    y: start.y + (top ? start.height - height : 0),
    width,
    height,
  };
}
