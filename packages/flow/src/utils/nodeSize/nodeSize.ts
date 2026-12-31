import type { Node } from "@xyflow/react";

/**
 * A node's on-screen size. `measured` is what React Flow read from the DOM;
 * `width`/`height` are what we stored, and go stale as a card's content grows;
 * `initialWidth`/`initialHeight` are the definition's pre-measure hint, which
 * React Flow drops as soon as it has measured the node.
 */
export function nodeSize(
  node: Pick<
    Node,
    "measured" | "width" | "height" | "initialWidth" | "initialHeight"
  >
): {
  width: number;
  height: number;
} {
  return {
    width: node.measured?.width ?? node.width ?? node.initialWidth ?? 0,
    height: node.measured?.height ?? node.height ?? node.initialHeight ?? 0,
  };
}
