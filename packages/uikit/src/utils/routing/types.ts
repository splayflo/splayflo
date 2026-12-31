import type { Point } from "@/utils/bezier";
import type { WireBand } from "@/utils/wireBands/types";

/** An axis-aligned rectangle in flow coordinates. */
export type Rect = { x: number; y: number; w: number; h: number };

/** Which side of a card a socket sits on. Sets the stub direction. */
export type Side = "left" | "right";

/** One end of a wire: where it attaches, which way it leaves, and whose card it is. */
export type Endpoint = { point: Point; side: Side; nodeId: string };

export type RouteRequest = {
  id: string;
  bands?: readonly WireBand[];
  source: Endpoint;
  target: Endpoint;
  /**
   * A wire that exists only while the pointer is down and has no settled edge
   * it corresponds to yet. It routes last, pays no toll, claims no lane and
   * stays out of the spread, so the settled wires do not rearrange themselves
   * around a preview that is about to disappear.
   */
  transient?: boolean;
  /**
   * Order and ownership key, when it differs from `id`. A drag preview that
   * already knows which edge it will become passes that edge's id here, so it
   * routes in the same position, under the same toll, as the wire it turns
   * into — and releasing the pointer changes nothing on screen.
   */
  sortKey?: string;
};

/**
 * A finished route. `degraded` means no legal path existed and this is the
 * fallback — cards overlapping, or the expansion cap reached.
 */
export type RoutedPath = { points: Point[]; degraded: boolean };

/**
 * A stretch of one lattice line, along that line's own axis. `owner` is the
 * edge that laid it, so a route is never charged for its own lanes.
 */
export type Span = { lo: number; hi: number; coord: number; owner: string };

/** Lattice lines earlier routes in the same batch already ride, keyed by line. */
export type Occupancy = Map<string, Span[]>;

export type RoutingOptions = {
  /** Penalty per direction change, in length units. */
  bend: number;
  /** Spread coincident channels apart. */
  nudge: boolean;
  /** Restrict each edge's obstacle set to a local box. */
  clip: boolean;
};

/** One interior run of a routed wire, as the spreader sees it. */
export type Member = {
  /** Index of the route in the batch. */
  route: number;
  /** The run is `points[index]` → `points[index + 1]`. */
  index: number;
  vertical: boolean;
  /** Where the run sits across its axis: x if vertical, y if horizontal. */
  coord: number;
  /** Where the run starts and ends along its axis. */
  lo: number;
  hi: number;
};

/**
 * Where a member's coordinate may go, kept as two pairs because only one of
 * them may be relaxed: a card's clearance can be borrowed in a tight gap, a
 * neighbouring run's minimum length cannot. ±Infinity means unbounded.
 */
export type FreeRange = {
  cardLo: number;
  cardHi: number;
  runLo: number;
  runHi: number;
};
