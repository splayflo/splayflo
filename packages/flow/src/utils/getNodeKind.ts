import type { Node } from "@xyflow/react";

/** Reads a node's domain kind (`data.kind`) when present and a string. */
export function getNodeKind(
  node: Pick<Node, "data"> | null | undefined
): string | undefined {
  const kind = node?.data?.kind;
  return typeof kind === "string" ? kind : undefined;
}
