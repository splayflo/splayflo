import type { JSX } from "react";
import type { NodeSocketShape } from "./NodeSocket.tokens";

/**
 * Canonical viewport for each shape. Width and height in SVG user units.
 * Pointed and asymmetric shapes get wider viewports than the visual height
 * so the apex has room to breathe. The component renders at a fixed
 * pixel size; the viewport just sets the coordinate space.
 */
export interface ShapeGeometry {
  width: number;
  height: number;
  /** True if the shape changes appearance when mirrored along the vertical axis. */
  asymmetric: boolean;
  /** The inner SVG body (paths / primitives). Inherits fill / stroke from parent. */
  body: JSX.Element;
}

export interface Point {
  x: number;
  y: number;
}

/**
 * Build a path for a polygon with every corner rounded by a true circular
 * arc of radius `r`. The straight edges stay straight — only the tips bend —
 * and because each corner is a constant-radius arc the stroke reads as
 * rounded on both the inside and the outside. Vertices must be listed
 * clockwise in SVG (y-down) coordinates.
 */
function roundedPolygonPath(points: Point[], r: number): string {
  const sub = (a: Point, b: Point): Point => ({ x: a.x - b.x, y: a.y - b.y });
  const add = (a: Point, b: Point): Point => ({ x: a.x + b.x, y: a.y + b.y });
  const scale = (a: Point, s: number): Point => ({ x: a.x * s, y: a.y * s });
  const dot = (a: Point, b: Point): number => a.x * b.x + a.y * b.y;
  const length = (a: Point): number => Math.hypot(a.x, a.y);
  const dist = (a: Point, b: Point): number => length(sub(a, b));
  const norm = (a: Point): Point => {
    const l = length(a) || 1;
    return { x: a.x / l, y: a.y / l };
  };
  const clamp = (v: number, lo: number, hi: number): number =>
    Math.max(lo, Math.min(hi, v));
  const fmt = (p: Point): string => `${p.x.toFixed(3)} ${p.y.toFixed(3)}`;

  const n = points.length;
  let d = "";

  for (let i = 0; i < n; i++) {
    const prev = points[(i - 1 + n) % n];
    const curr = points[i];
    const next = points[(i + 1) % n];

    const toPrev = norm(sub(prev, curr));
    const toNext = norm(sub(next, curr));

    // Back off from the vertex along each edge so the inscribed arc has
    // radius r. Clamp to half the shorter edge so adjacent corners never
    // overlap on a short edge.
    const angle = Math.acos(clamp(dot(toPrev, toNext), -1, 1));
    const back = Math.min(
      r / Math.tan(angle / 2),
      0.5 * dist(prev, curr),
      0.5 * dist(next, curr)
    );

    const enter = add(curr, scale(toPrev, back));
    const leave = add(curr, scale(toNext, back));

    // Sweep direction follows the turn handedness for a clockwise polygon.
    const cross = toPrev.x * toNext.y - toPrev.y * toNext.x;
    const sweep = cross < 0 ? 1 : 0;

    d += i === 0 ? `M ${fmt(enter)} ` : `L ${fmt(enter)} `;
    d += `A ${r} ${r} 0 0 ${sweep} ${fmt(leave)} `;
  }

  return `${d}Z`;
}

// All shapes live in one 24×24 viewport and are sized for equal OPTICAL area,
// not equal bounding boxes. A square fills its box, so its ink is the smallest;
// a circle covers ~79% of its box, so it grows; a diamond covers ~50%, so it
// grows the most. Tuned visually on a dark canvas until all three read as the
// same size. Center is (12, 12).

/**
 * Multi-connection sockets stretch the single shape along the card edge:
 * top and bottom halves pushed apart by MULTI_GAP units, joined by straight
 * vertical sides. The multi viewport is 24 × (24 + MULTI_GAP). Rendered ink
 * width must equal the single variant's exactly (see the 2026-07-13 spec).
 */
export const MULTI_GAP = 11;

const SQUARE: ShapeGeometry = {
  width: 24,
  height: 24,
  asymmetric: false,
  // Half-side 8.1 → 16.2×16.2 ink, corner radius ≈ 0.42 × half-side.
  // Inset 0.4 from the old 17×17 so the thicker stroke's outer edge holds the
  // same footprint (stroke straddles the path, growing 0.4 outward at 3.2px).
  body: <rect height="16.2" rx="3.2" ry="3.2" width="16.2" x="3.9" y="3.9" />,
};

const CIRCLE: ShapeGeometry = {
  width: 24,
  height: 24,
  asymmetric: false,
  // r 9.25 — middle ground. Filled disc reads a touch larger than the square;
  // hollow disc doesn't bulge past the hollow square the way 9.4 did.
  body: <circle cx="12" cy="12" r="9.25" />,
};

// Square rotated 45° (rhombus). Vertices on the axes at half-diagonal 11.3
// about (12, 12), so the ink bounding box (≈22.6 × 22.6) is centered. A solid
// diamond covers ~50% of its box, so it still needs the largest box of the
// three — but its diagonal span made it read a touch large next to circle and
// square, so the half-diagonal is trimmed from 11.6 to 11.3.
// Symmetric about both axes, so it never needs mirroring per side.
const DIAMOND_VERTICES: Point[] = [
  { x: 12, y: 0.7 }, // top
  { x: 23.3, y: 12 }, // right
  { x: 12, y: 23.3 }, // bottom
  { x: 0.7, y: 12 }, // left
];

const DIAMOND_R = 3;
const DIAMOND_HALF = 11.3;
// The single diamond's 90° side tip is rounded with r=3: the arc's center
// sits r/sin(45°) in from the vertex, so the fill peaks 3(√2−1) short of
// 12 ± 11.3. The multi's straight sides are tangents the fill touches
// exactly — they MUST sit at the arc peak or the multi renders wider than
// the single.
const DIAMOND_MULTI_HALF = DIAMOND_HALF - DIAMOND_R * (Math.SQRT2 - 1);

const DIAMOND_MULTI_VERTICES: Point[] = [
  { x: 12, y: 0.7 },
  { x: 12 + DIAMOND_MULTI_HALF, y: 12 },
  { x: 12 + DIAMOND_MULTI_HALF, y: 12 + MULTI_GAP },
  { x: 12, y: 23.3 + MULTI_GAP },
  { x: 12 - DIAMOND_MULTI_HALF, y: 12 + MULTI_GAP },
  { x: 12 - DIAMOND_MULTI_HALF, y: 12 },
];

const DIAMOND: ShapeGeometry = {
  width: 24,
  height: 24,
  asymmetric: false,
  body: (
    <path
      d={roundedPolygonPath(DIAMOND_VERTICES, DIAMOND_R)}
      strokeLinejoin="round"
    />
  ),
};

// Pointy-top hexagon (the flat-top rotated 90°). The vertical sides sit at
// the horizontal midline, so the multi stretch just lengthens them; the old
// flat-top would stretch into an eight-sided blob.
const HEXAGON_VERTICES: Point[] = [
  { x: 12, y: 2 }, // top
  { x: 20.4, y: 6.8 }, // upper right
  { x: 20.4, y: 17.2 }, // lower right
  { x: 12, y: 22 }, // bottom
  { x: 3.6, y: 17.2 }, // lower left
  { x: 3.6, y: 6.8 }, // upper left
];

const HEXAGON_MULTI_VERTICES: Point[] = [
  { x: 12, y: 2 },
  { x: 20.4, y: 6.8 },
  { x: 20.4, y: 17.2 + MULTI_GAP },
  { x: 12, y: 22 + MULTI_GAP },
  { x: 3.6, y: 17.2 + MULTI_GAP },
  { x: 3.6, y: 6.8 },
];

const HEXAGON: ShapeGeometry = {
  width: 24,
  height: 24,
  asymmetric: false,
  body: (
    <path
      d={roundedPolygonPath(HEXAGON_VERTICES, 2.4)}
      strokeLinejoin="round"
    />
  ),
};

const CIRCLE_MULTI: ShapeGeometry = {
  width: 24,
  height: 24 + MULTI_GAP,
  asymmetric: false,
  // Stadium: rx = ry = half the width, so the caps are the single circle's
  // own semicircles.
  body: (
    <rect
      height={18.5 + MULTI_GAP}
      rx="9.25"
      ry="9.25"
      width="18.5"
      x="2.75"
      y="2.75"
    />
  ),
};

const SQUARE_MULTI: ShapeGeometry = {
  width: 24,
  height: 24 + MULTI_GAP,
  asymmetric: false,
  body: (
    <rect
      height={16.2 + MULTI_GAP}
      rx="3.2"
      ry="3.2"
      width="16.2"
      x="3.9"
      y="3.9"
    />
  ),
};

const DIAMOND_MULTI: ShapeGeometry = {
  width: 24,
  height: 24 + MULTI_GAP,
  asymmetric: false,
  body: (
    <path
      d={roundedPolygonPath(DIAMOND_MULTI_VERTICES, DIAMOND_R)}
      strokeLinejoin="round"
    />
  ),
};

const HEXAGON_MULTI: ShapeGeometry = {
  width: 24,
  height: 24 + MULTI_GAP,
  asymmetric: false,
  body: (
    <path
      d={roundedPolygonPath(HEXAGON_MULTI_VERTICES, 2.4)}
      strokeLinejoin="round"
    />
  ),
};

const SHAPES: Record<NodeSocketShape, ShapeGeometry> = {
  circle: CIRCLE,
  square: SQUARE,
  diamond: DIAMOND,
  hexagon: HEXAGON,
};

const MULTI_SHAPES: Record<NodeSocketShape, ShapeGeometry> = {
  circle: CIRCLE_MULTI,
  square: SQUARE_MULTI,
  diamond: DIAMOND_MULTI,
  hexagon: HEXAGON_MULTI,
};

export function getShapeGeometry(
  shape: NodeSocketShape,
  multi = false
): ShapeGeometry {
  return multi ? MULTI_SHAPES[shape] : SHAPES[shape];
}

/**
 * Hexagon vertex ring, clockwise from the top. The polymorphic socket paints
 * one flat wedge per side, and each wedge is the triangle from the shape's
 * centre out to a pair of adjacent vertices — so it needs the corners, not
 * just the rendered path.
 */
export function getHexagonVertices(multi: boolean): readonly Point[] {
  return multi ? HEXAGON_MULTI_VERTICES : HEXAGON_VERTICES;
}

/**
 * Centre of the hexagon's ink. The multi variant stretches downward by
 * MULTI_GAP, so its centre sits half a gap below the single's.
 */
export function getHexagonCentre(multi: boolean): Point {
  return { x: 12, y: multi ? 12 + MULTI_GAP / 2 : 12 };
}
