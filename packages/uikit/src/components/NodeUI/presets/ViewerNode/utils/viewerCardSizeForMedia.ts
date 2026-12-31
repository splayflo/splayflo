import type { ViewerNodeSize } from "../ViewerNode.types";

/**
 * The card size that shows media whole with nothing around it but the card's
 * own chrome. The media keeps its ratio and never scales up; it scales down
 * until it fits under the media height limit and inside the card's maximum.
 * Sizes round up, so the pane is never a fraction of a pixel short.
 *
 * `chrome` is everything in the card that is not the media pane: header,
 * input row, and the content region's inset. It may be fractional; the card
 * rounds up as a whole.
 */
export function viewerCardSizeForMedia({
  media,
  chrome,
  mediaMaxHeight,
  min,
  max,
}: {
  media: ViewerNodeSize;
  chrome: ViewerNodeSize;
  mediaMaxHeight: number;
  min: ViewerNodeSize;
  max: ViewerNodeSize;
}): ViewerNodeSize {
  const scale = Math.min(
    1,
    mediaMaxHeight / media.height,
    (max.width - chrome.width) / media.width,
    (max.height - chrome.height) / media.height
  );

  return {
    width: clamp(
      Math.ceil(media.width * scale + chrome.width),
      min.width,
      max.width
    ),
    height: clamp(
      Math.ceil(media.height * scale + chrome.height),
      min.height,
      max.height
    ),
  };
}

function clamp(value: number, lower: number, upper: number): number {
  return Math.min(upper, Math.max(lower, value));
}
