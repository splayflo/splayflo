import type { Node } from "@xyflow/react";

/**
 * `dragging` and `resizing` set to false. A save taken mid-gesture stores
 * them, and React Flow leaves them set when it aborts a drag; left alone, the
 * canvas would never be quiet (spec §2, "Stale flags").
 */
export function clearStaleDragFlags(nodes: Node[]): Node[] {
  if (!nodes.some((node) => node.dragging === true || node.resizing === true)) {
    return nodes;
  }
  return nodes.map((node) =>
    node.dragging === true || node.resizing === true
      ? { ...node, dragging: false, resizing: false }
      : node
  );
}
