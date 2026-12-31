import { PAD, STUB } from "./constants";
import { dejog } from "./dejog";
import { inflate } from "./inflate";
import { markOccupied } from "./markOccupied";
import { nudge } from "./nudge";
import { routeEdge } from "./routeEdge";
import type {
  Endpoint,
  Occupancy,
  Rect,
  RoutedPath,
  RouteRequest,
  RoutingOptions,
} from "./types";

/**
 * The entry point is batch, not per-edge, and deliberately so: nudging spreads
 * every segment sharing a channel, which a single-edge call cannot see. A
 * per-edge signature would silently drop stage 3 and leave sibling wires
 * coincident at the socket.
 *
 * `cards` holds BARE card rects keyed by node id; this function inflates them by
 * the clearance. Keying by id is what lets `routeEdge` tell an endpoint's own
 * card from a neighbour's.
 */
/** Identity of one socket approach: the point it leaves from and the way out. */
function socketKey(end: Endpoint): string {
  return `${end.side}:${Math.round(end.point.x)},${Math.round(end.point.y)}`;
}

export function routeAll(
  requests: RouteRequest[],
  cards: Map<string, Rect>,
  options: RoutingOptions
): Map<string, RoutedPath> {
  const boxesByNode = new Map<string, Rect>();

  for (const [id, rect] of cards) {
    boxesByNode.set(id, inflate(rect, PAD));
  }

  // Sequential, not mapped: each route is charged for the lanes the routes
  // before it took, which is what makes wires diverge at the first junction
  // instead of shadowing one another to the far side of the canvas. Sorting by
  // id first keeps that dependence deterministic — React Flow's edge array
  // order is not stable, and unsorted input would reshuffle lanes on re-render.
  const occupancy: Occupancy = new Map();

  // Reserve every socket approach before routing anything. A wire's first and
  // last runs are pinned by their sockets — it cannot move them however much
  // the lane costs. Charging only for lanes already routed lets whichever wire
  // goes first take a lane another wire has no choice but to use, and the two
  // then run a few pixels apart for hundreds of pixels, which reads as one wire
  // going out and coming back. Reserving up front makes the wires that do have
  // a choice give way to the wires that do not.
  //
  // Owned by the socket, never by the edge, and reserved once: several wires
  // meeting at one fan-in handle share that approach, and an edge-owned
  // reservation would charge each of them for the others' copies of the one
  // lane none of them can avoid.
  const reserved = new Set<string>();

  for (const req of requests) {
    if (req.transient) {
      continue;
    }

    for (const end of [req.source, req.target]) {
      const key = socketKey(end);

      if (reserved.has(key)) {
        continue;
      }

      reserved.add(key);
      const dir = end.side === "right" ? 1 : -1;
      markOccupied(
        occupancy,
        [end.point, { x: end.point.x + dir * STUB, y: end.point.y }],
        key
      );
    }
  }

  const routed = [...requests]
    .sort(
      (p, q) =>
        Number(p.transient ?? false) - Number(q.transient ?? false) ||
        ((p.sortKey ?? p.id) < (q.sortKey ?? q.id) ? -1 : 1)
    )
    .map((req) => {
      // A transient wire pays no toll and claims no lane. It is redrawn on
      // every pointer move, so charging it against every settled wire made it
      // buy long detours and re-pick them frame to frame — it wandered instead
      // of following the cursor.
      const path = routeEdge(
        req.source,
        req.target,
        boxesByNode,
        options,
        req.transient ? undefined : occupancy,
        new Set([
          req.sortKey ?? req.id,
          socketKey(req.source),
          socketKey(req.target),
        ])
      );

      if (!req.transient) {
        markOccupied(occupancy, path.points, req.sortKey ?? req.id);
      }

      return { id: req.id, transient: req.transient ?? false, ...path };
    });

  if (options.nudge) {
    // Settled wires only. A transient wire is redrawn on every pointer move;
    // letting it into the spread would shove the wires around it as the cursor
    // moved, and they would spring back the moment the drag ended.
    nudge(
      routed.filter((r) => !r.transient),
      [...boxesByNode.values()]
    );
  }

  dejog(routed, [...boxesByNode.values()]);

  const out = new Map<string, RoutedPath>();

  for (const r of routed) {
    out.set(r.id, { points: r.points, degraded: r.degraded });
  }

  return out;
}
