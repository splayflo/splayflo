/** Viewport-space rect corner, as returned by `getBoundingClientRect`. */
export type Corner = { left: number; top: number };

/** One handle as React Flow cached it: node-relative, in flow units. */
export type StoredHandle = { id: string; x: number; y: number };

export type NodeHandleSnapshot = {
  nodeId: string;
  /** The `.react-flow__node` element corner, in viewport space. */
  nodeCorner: Corner;
  /** Current canvas zoom. Stored bounds are flow units, live rects are screen. */
  zoom: number;
  /** What the store believes (`internals.handleBounds`). */
  stored: readonly StoredHandle[];
  /** What the DOM actually shows, keyed by handle id. Missing = not rendered. */
  live: Readonly<Record<string, Corner>>;
};

export type HandleDivergence = {
  nodeId: string;
  handleId: string;
  /** Live minus stored, in flow units. Positive dy = socket sits below the wire. */
  dx: number;
  dy: number;
};

/**
 * Compares React Flow's cached handle positions against where the sockets
 * actually are. Non-empty means edges are being drawn to stale coordinates —
 * the wire misses the socket until something forces `updateNodeInternals`.
 *
 * Pure so it can be tested without a DOM: callers supply the measurements.
 */
export function handleBoundsDivergence(
  snapshot: NodeHandleSnapshot,
  tolerance: number
): HandleDivergence[] {
  const { nodeId, nodeCorner, zoom, stored, live } = snapshot;
  if (zoom === 0) {
    return [];
  }
  const found: HandleDivergence[] = [];
  for (const handle of stored) {
    const corner = live[handle.id];
    if (!corner) {
      continue;
    }
    const dx = (corner.left - nodeCorner.left) / zoom - handle.x;
    const dy = (corner.top - nodeCorner.top) / zoom - handle.y;
    if (Math.abs(dx) > tolerance || Math.abs(dy) > tolerance) {
      found.push({
        nodeId,
        handleId: handle.id,
        dx: Math.round(dx * 10) / 10,
        dy: Math.round(dy * 10) / 10,
      });
    }
  }
  return found;
}
