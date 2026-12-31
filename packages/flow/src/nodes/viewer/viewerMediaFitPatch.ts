import type { Node } from "@xyflow/react";

type Size = { width: number; height: number };

/**
 * The size that fits a viewer card to media that just loaded, or null when
 * the card keeps its size.
 *
 * The card hugs every media exactly, as media nodes hug their picture: a
 * 16:9 result after a square one takes the 16:9 card, not the square's
 * height. `data.cardFit === "manual"` (the user resized the card by hand)
 * stops it for good. `"grow"` and `"hug"` are left on cards saved when only
 * the first media fit exactly; they fit like a card with nothing recorded.
 *
 * It never compares with the card's current size: React Flow measures a new
 * size on its next layout, which a hidden tab does not run, so a measured
 * size can be the one before the last fit.
 */
export function viewerMediaFitPatch(
  node: Pick<Node, "data">,
  wanted: Size
): Size | null {
  return node.data.cardFit === "manual"
    ? null
    : { width: wanted.width, height: wanted.height };
}
