type Wire = { id: string; source: string; target: string };

/**
 * Whether two edge lists have the same wiring: the same ids, sources and
 * targets in the same order. Edge data (a wire's animation state) does not
 * count, so a subscriber that only cares about the graph ignores it.
 */
export function sameWiring<TEdge extends Wire>(
  a: readonly TEdge[],
  b: readonly TEdge[]
): boolean {
  return (
    a.length === b.length &&
    a.every((edge, index) => {
      const other = b[index];
      return (
        other !== undefined &&
        edge.id === other.id &&
        edge.source === other.source &&
        edge.target === other.target
      );
    })
  );
}
