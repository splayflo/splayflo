import * as Y from "yjs";
import type { NodeIncarnation } from "./types";

/** The item ID is stable for an integrated node map until that map is replaced. */
export function readNodeIncarnation(node: unknown): NodeIncarnation | null {
  // Yjs attaches the Item in AbstractType._integrate. Top-level maps and
  // unintegrated types have no Item, and a detached node's Item is deleted.
  if (
    !(node instanceof Y.Map) ||
    node.doc === null ||
    node._item === null ||
    node._item.deleted
  ) {
    return null;
  }
  const { client, clock } = node._item.id;
  return { client, clock };
}
