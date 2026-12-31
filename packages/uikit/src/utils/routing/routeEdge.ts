import type { Point } from "@/utils/bezier";
import { buildLattice } from "./buildLattice";
import { MARGIN, PAD, STUB } from "./constants";
import { deflate } from "./deflate";
import { freeStub } from "./freeStub";
import { insideAny } from "./insideAny";
import { lBend } from "./lBend";
import { search } from "./search";
import { simplify } from "./simplify";
import type {
  Endpoint,
  Occupancy,
  Rect,
  RoutedPath,
  RoutingOptions,
} from "./types";

function clipFor(a: Point, b: Point, m: number): Rect {
  return {
    x: Math.min(a.x, b.x) - m,
    y: Math.min(a.y, b.y) - m,
    w: Math.abs(b.x - a.x) + 2 * m,
    h: Math.abs(b.y - a.y) + 2 * m,
  };
}

function boxesIn(all: Rect[], c: Rect): Rect[] {
  return all.filter(
    (b) =>
      b.x < c.x + c.w && b.x + b.w > c.x && b.y < c.y + c.h && b.y + b.h > c.y
  );
}

/** Does this card physically cover the point — not merely its clearance margin? */
function covers(b: Rect, x: number, y: number): boolean {
  return insideAny(x, y, [deflate(b, PAD)]);
}

const dirOf = (side: Endpoint["side"]): number => (side === "right" ? 1 : -1);

/**
 * Route one edge. Obstacles arrive keyed by node id so an endpoint's own card is
 * identifiable: it stays an obstacle, which is what makes a feedback wire wrap
 * its own node rather than cut through it.
 *
 * Three tiers of concession, in order, and no card is ever removed merely to
 * borrow its clearance:
 *  1. Stubs clear of every clearance box.
 *  2. A stub inside a neighbour's margin — that box is SHRUNK to its bare rect.
 *  3. A card physically covering a socket — LIFTED, because a wire cannot route
 *     around a card it starts underneath.
 */
export function routeEdge(
  source: Endpoint,
  target: Endpoint,
  boxesByNode: Map<string, Rect>,
  options: RoutingOptions,
  occupancy?: Occupancy,
  self?: ReadonlySet<string>
): RoutedPath {
  const s = source.point;
  const t = target.point;
  const ownS = boxesByNode.get(source.nodeId);
  const ownT = boxesByNode.get(target.nodeId);
  const all = [...boxesByNode.values()];

  const nomS = { x: s.x + dirOf(source.side) * STUB, y: s.y };
  const nomT = { x: t.x + dirOf(target.side) * STUB, y: t.y };
  const clip = options.clip ? clipFor(nomS, nomT, MARGIN) : null;
  const pool = clip ? boxesIn(all, clip) : all;

  const othersS = pool.filter((b) => b !== ownS);
  const othersT = pool.filter((b) => b !== ownT);

  let fitS = freeStub(s, dirOf(source.side), othersS);
  let fitT = freeStub(t, dirOf(target.side), othersT);
  let lifted = false;

  if (!fitS) {
    fitS = freeStub(
      s,
      dirOf(source.side),
      othersS.filter((b) => !covers(b, s.x, s.y))
    );
    lifted = true;
  }

  if (!fitT) {
    fitT = freeStub(
      t,
      dirOf(target.side),
      othersT.filter((b) => !covers(b, t.x, t.y))
    );
    lifted = true;
  }

  if (!(fitS && fitT)) {
    return { points: lBend(s, t), degraded: true };
  }

  const sp = fitS.p;
  const tp = fitT.p;

  // Shrink, never remove: a card whose margin a stub borrowed stays an obstacle
  // as its bare rectangle, so the route may cross the margin but not the card.
  let obs = pool.map((b) =>
    (fitS.soft && insideAny(sp.x, sp.y, [b])) ||
    (fitT.soft && insideAny(tp.x, tp.y, [b]))
      ? deflate(b, PAD)
      : b
  );

  if (lifted) {
    obs = obs.filter(
      (b) =>
        !(covers(b, s.x, s.y) || covers(b, t.x, t.y)) ||
        b === ownS ||
        b === ownT
    );
  }

  let mid = search(
    buildLattice(obs, sp, tp, clip),
    obs,
    sp,
    tp,
    options.bend,
    occupancy,
    self
  );

  if (!mid && clip) {
    const wide = clipFor(sp, tp, MARGIN * 2);
    const wider = boxesIn(all, wide);
    mid = search(
      buildLattice(wider, sp, tp, wide),
      wider,
      sp,
      tp,
      options.bend,
      occupancy,
      self
    );
  }

  if (!mid) {
    return { points: lBend(s, t), degraded: true };
  }

  return { points: simplify([s, ...mid, t]), degraded: false };
}
