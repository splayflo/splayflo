/** Clearance kept between a wire and a card. */
export const PAD = 22;
/** Preferred perpendicular run out of a socket. */
export const STUB = 34;
/**
 * The stub ladder, longest first. `freeStub` takes the longest rung whose
 * segment is clear before it will shrink a neighbour: a shortened stub in a
 * tight gap beats borrowing a neighbour's clearance.
 */
export const STUB_STEPS = [0, -6, -12, -17, -21, -25, -28];
/** Cost of a direction change, in length units. Without it every route staircases. */
export const BEND = 60;
/** Corner radius, clamped per corner to half the shorter adjacent segment. */
export const RADIUS = 14;
/** Outside travel lane, offset from the obstacle bounding box. */
export const RING = 18;
/** Local clip around an edge. 150 fails nine times as often; past 250 buys nothing. */
export const MARGIN = 250;
/** Search cap, so one pathological edge cannot stall a frame. */
export const MAX_EXPAND = 12_000;
/** A hop shorter than this renders as a pinch rather than a step. */
export const MIN_JOG = 2 * RADIUS;
/**
 * Toll for riding a lane an earlier route already took, per unit length. Routes
 * are solved independently, so without a toll every wire in a batch picks the
 * same optimal corridor and the batch renders as one ribbon that only separates
 * where `nudge` prises it apart.
 *
 * Set to 0, and measured that way. On a dense canvas a toll of 2 does cut the
 * worst shared run from 314px to 94px. On an ordinary six-node canvas the same
 * toll turns 12 bends into 16, because a wire buys a staircase to dodge a lane
 * it had no real reason to avoid. Corners cost more readability than shared
 * lanes do, and `nudge` already spreads the lanes that genuinely coincide.
 */
export const SHARE_RATE = 0;
/**
 * How near two wires must be before they count as sharing a lane. A hairline
 * match is the wrong test: two wires exactly on top of each other at least look
 * obviously wrong, while two eight pixels apart read as one impossible wire that
 * goes out and comes back. This is the width at which a reader stops seeing two
 * lines, so it is the width the router and the probe work in, and the spacing
 * the spreader keeps between wires side by side.
 */
export const CORRIDOR = 24;
/** Axis tolerance for calling a segment horizontal or vertical. */
export const AXIS_EPS = 0.5;
/** Collinearity tolerance. Absorbs float noise only — 0.5 merged whole routes into a diagonal. */
export const COLLINEAR_EPS = 0.01;
/** Lattice de-duplication tolerance. */
export const LATTICE_EPS = 0.5;

/** The closest a spread wire may come to a bare card, when a tight gap forces it into the clearance. */
export const CLEARANCE_MARGIN = 6;
/** Bisection steps when searching for the widest spacing a tight group allows. 24 / 2^12 ≈ 0.006px. */
export const SPACING_STEPS = 12;
