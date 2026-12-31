import type { ViewerNodeSize } from "@/components/NodeUI/presets/ViewerNode/ViewerNode.types";

/** Controls retain their width and scale; only their enclosing card grows. */
export function viewerCardSizeForContent({
  width,
  contentHeight,
  chromeHeight,
  minHeight,
  maxHeight,
}: {
  width: number;
  contentHeight: number;
  chromeHeight: number;
  minHeight: number;
  maxHeight: number;
}): ViewerNodeSize {
  return {
    width,
    height: Math.min(
      maxHeight,
      Math.max(minHeight, Math.ceil(contentHeight + chromeHeight))
    ),
  };
}
