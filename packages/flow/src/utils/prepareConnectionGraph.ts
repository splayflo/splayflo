import type { ConnectionGraph, PrepareConnectionGraph } from "@/registry/types";

/** Transform only committed user connections, once for the whole gesture. */
export function prepareConnectionGraph(
  before: ConnectionGraph,
  appended: ConnectionGraph,
  prepare?: PrepareConnectionGraph
): ConnectionGraph {
  if (!prepare) {
    return appended;
  }
  const existing = new Set(before.edges.map((edge) => edge.id));
  const added = new Set(
    appended.edges
      .filter((edge) => !existing.has(edge.id))
      .map((edge) => edge.id)
  );
  return added.size ? prepare(appended, added) : appended;
}
