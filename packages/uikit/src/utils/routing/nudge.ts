import type { Point } from "@/utils/bezier";
import { collectMembers } from "./collectMembers";
import { freeRange } from "./freeRange";
import { groupMembers } from "./groupMembers";
import { intersectRanges } from "./intersectRanges";
import { orderGroup } from "./orderGroup";
import { pinRange } from "./pinRange";
import { placeGroup } from "./placeGroup";
import { separationPairs } from "./separationPairs";
import { simplify } from "./simplify";
import type { FreeRange, Member, Rect } from "./types";

type Routed = { points: Point[] };

function move(routes: Routed[], m: Member, to: number): void {
  const pts = routes[m.route].points;

  for (const k of [m.index, m.index + 1]) {
    pts[k] = m.vertical ? { ...pts[k], x: to } : { ...pts[k], y: to };
  }
}

function spreadAxis(
  routes: Routed[],
  boxes: Rect[],
  vertical: boolean,
  guardAcross: boolean
): void {
  // Runs on the other axis that a stretched neighbour must not reach. Only
  // once that axis is final: in the first pass they are the bundles the second
  // pass spreads, and guarding against them froze the wires it should fan.
  // Read again only after a group moved something: a move stretches the
  // other axis's runs, and nothing else changes them within a pass.
  let across: Member[] = guardAcross
    ? collectMembers(routes, !vertical, true)
    : [];
  let acrossStale = false;
  const acrossRuns = (): Member[] => {
    if (acrossStale) {
      across = collectMembers(routes, !vertical, true);
      acrossStale = false;
    }

    return across;
  };
  const members = collectMembers(routes, vertical);
  const initial = members.map((m) =>
    freeRange(m, routes[m.route].points, boxes, across)
  );

  for (const group of groupMembers(members, initial)) {
    if (group.length < 2) {
      continue;
    }

    // Recomputed now, because a neighbouring run of the same route may have
    // moved since; intersected, so the range cannot grow into a group that
    // was already placed. Rule 3: one moving run per route per group — a
    // later one is pinned, not dropped, so the others still keep clear of it.
    const seen = new Set<number>();
    const acrossNow = acrossRuns();
    const ranges: FreeRange[] = group.map((i) => {
      const m = members[i];

      if (seen.has(m.route)) {
        return pinRange(m.coord);
      }

      seen.add(m.route);
      return intersectRanges(
        initial[i],
        freeRange(m, routes[m.route].points, boxes, acrossNow)
      );
    });

    const order = orderGroup(
      group.map((i) => members[i]),
      routes,
      ranges
    );
    const ordered = order.map((k) => members[group[k]]);
    const orderedRanges = order.map((k) => ranges[k]);
    const placed = placeGroup(
      ordered.map((m) => m.coord),
      orderedRanges,
      separationPairs(ordered, orderedRanges)
    );

    ordered.forEach((m, k) => {
      if (Math.abs(placed[k] - m.coord) > 1e-9) {
        move(routes, m, placed[k]);
        acrossStale = guardAcross;
      }
    });
  }
}

/**
 * Stage 3 — spreading. Independently optimal routes share lanes, and every lane
 * the search can offer sits on a card's clearance edge, so wires bound for one
 * card pile up beside it.
 *
 * Each run gets the room it actually has (cards, and the runs either side of
 * it), runs that could collide are grouped, and each group is fanned out
 * `CORRIDOR` apart with the least movement. A run alone on its lane does not
 * move. Verticals go first; horizontals are re-collected after, so they see the
 * spans the vertical pass produced.
 */
export function nudge(routes: Routed[], boxes: Rect[]): void {
  spreadAxis(routes, boxes, true, false);
  spreadAxis(routes, boxes, false, true);

  for (const r of routes) {
    r.points = simplify(r.points);
  }
}
