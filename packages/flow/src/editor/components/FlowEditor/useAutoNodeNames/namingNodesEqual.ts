/** The only node fields `NameSourceContext` exposes. */
type NamingNode = {
  id: string;
  type?: string;
  data: Record<string, unknown>;
};

/**
 * Equality for the auto-naming node subscription.
 *
 * `NameSourceContext.nodes` is declared as `{ id, type, data }[]` — a node's
 * position is not part of the naming input and never was. React Flow replaces
 * the dragged node's object on every mousemove though, so subscribing with
 * `useNodes()` (which compares element identity) re-runs on every frame of
 * every drag. Held in the editor body, that re-rendered the whole FlowEditor —
 * ReactFlow, controls, background, node picker — ~4 times per frame.
 *
 * Comparing only the fields the contract exposes makes a position change a
 * no-op, so the subscription keeps its previous array and neither the render
 * nor the naming effect runs.
 */
export function namingNodesEqual(
  a: readonly NamingNode[],
  b: readonly NamingNode[]
): boolean {
  if (a === b) {
    return true;
  }
  if (a.length !== b.length) {
    return false;
  }
  for (const [index, left] of a.entries()) {
    const right = b[index];
    if (
      left.id !== right.id ||
      left.type !== right.type ||
      left.data !== right.data
    ) {
      return false;
    }
  }
  return true;
}
