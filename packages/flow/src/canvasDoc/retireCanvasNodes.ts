import type { FlowLists } from "./types";

/** Retire only the named kinds and their wires in the editor's projection. */
export function retireCanvasNodes(
  graph: FlowLists,
  kinds: ReadonlySet<string> | undefined
): FlowLists {
  if (!kinds?.size) {
    return graph;
  }
  const retired = new Set(
    graph.nodes
      .filter(
        ({ type, data }) =>
          (type !== undefined && kinds.has(type)) ||
          (typeof data.kind === "string" && kinds.has(data.kind))
      )
      .map(({ id }) => id)
  );
  if (retired.size === 0) {
    return graph;
  }
  return {
    nodes: graph.nodes.filter(({ id }) => !retired.has(id)),
    edges: graph.edges.filter(
      ({ source, target }) => !(retired.has(source) || retired.has(target))
    ),
  };
}
