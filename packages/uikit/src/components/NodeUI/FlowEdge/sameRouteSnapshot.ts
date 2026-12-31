import type { Rect, RouteRequest } from "@/utils/routing";

type Snapshot = { cards: Map<string, Rect>; requests: RouteRequest[] };

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
}

function sameRequest(a: RouteRequest, b: RouteRequest): boolean {
  return (
    a.id === b.id &&
    a.sortKey === b.sortKey &&
    a.transient === b.transient &&
    (a.bands?.length ?? 0) === (b.bands?.length ?? 0) &&
    (a.bands ?? []).every((band, index) => {
      const other = b.bands?.[index];
      return (
        other?.id === band.id &&
        other.x === band.x &&
        other.y === band.y &&
        other.offset === band.offset
      );
    }) &&
    a.source.nodeId === b.source.nodeId &&
    a.source.side === b.source.side &&
    a.source.point.x === b.source.point.x &&
    a.source.point.y === b.source.point.y &&
    a.target.nodeId === b.target.nodeId &&
    a.target.side === b.target.side &&
    a.target.point.x === b.target.point.x &&
    a.target.point.y === b.target.point.y
  );
}

/**
 * Do two routing snapshots describe the same problem?
 *
 * The selector that builds them allocates a fresh object every time React Flow
 * writes anything at all — a selection, a hover, a run state. Without this the
 * publisher re-rendered and re-solved every edge on the canvas for each of
 * those, which is most of what a render profiler shows on a busy canvas. Only
 * geometry belongs in the comparison: nothing else changes a route.
 */
export function sameRouteSnapshot(a: Snapshot, b: Snapshot): boolean {
  if (
    a.cards.size !== b.cards.size ||
    a.requests.length !== b.requests.length
  ) {
    return false;
  }

  for (const [id, rect] of a.cards) {
    const other = b.cards.get(id);

    if (!(other && sameRect(rect, other))) {
      return false;
    }
  }

  return a.requests.every((request, i) => sameRequest(request, b.requests[i]));
}
