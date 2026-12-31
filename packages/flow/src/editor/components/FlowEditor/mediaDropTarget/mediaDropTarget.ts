export type MediaDropTarget = "canvas" | "ignore";

/**
 * Whether the canvas handler should import this drop.
 *
 * React Flow's `onDrop` sits on the root, so it sees drops on nodes as well as
 * on the pane. A media node stops its own drop before this runs; every other
 * node kind is refused here, because overlaying an LLM or viewer with imported
 * media is not a gesture anyone means.
 */
export function mediaDropTarget({
  nodeId,
  kindOfNode,
  groupKind,
}: {
  nodeId: string | null;
  kindOfNode: (id: string) => string | undefined;
  groupKind: string;
}): MediaDropTarget {
  if (nodeId === null) {
    return "canvas";
  }
  return kindOfNode(nodeId) === groupKind ? "canvas" : "ignore";
}
