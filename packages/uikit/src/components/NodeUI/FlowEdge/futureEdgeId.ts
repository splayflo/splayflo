/**
 * The id React Flow's `addEdge` will give an edge for this connection. A drag
 * preview that knows the edge it will become routes under this key, so the
 * release changes nothing on screen.
 */
export function futureEdgeId(connection: {
  source: string;
  sourceHandle?: string | null;
  target: string;
  targetHandle?: string | null;
}): string {
  return `xy-edge__${connection.source}${connection.sourceHandle ?? ""}-${connection.target}${connection.targetHandle ?? ""}`;
}
