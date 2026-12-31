import type { Node } from "@xyflow/react";

/**
 * A stored node must carry no transient state: selection, drag and resize
 * flags, and the frame drop highlight all belong to the moment, not to the
 * document. Every other key keeps its place, `data` included (Yjs editor
 * model spec, Decisions, row 14).
 */
export function cleanNodeForHistory(node: Node): Node {
  const copy: Node = { ...node, data: { ...node.data } };
  Reflect.deleteProperty(copy, "selected");
  Reflect.deleteProperty(copy, "dragging");
  Reflect.deleteProperty(copy, "resizing");
  Reflect.deleteProperty(copy.data, "dropActive");
  return copy;
}
