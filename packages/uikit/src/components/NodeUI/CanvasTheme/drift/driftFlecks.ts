import { mulberry32 } from "@/components/NodeUI/CanvasTheme/mulberry32";
import type {
  DriftFleck,
  DriftPlaneSpec,
  DriftRange,
} from "@/components/NodeUI/CanvasTheme/types";

const within = (random: () => number, [low, high]: DriftRange) =>
  low + (high - low) * random();

/** Candidates an evenly spaced fleck picks the most open of. */
const SPACED_CANDIDATES = 12;

/**
 * Every fleck of one plane, scattered over its period. By default the
 * scatter is uniform: it clumps and leaves gaps the way suspended dust does,
 * where a spaced-out scatter of small flecks reads as a pattern. A class
 * with `spacing: "even"` is spread out instead: each fleck takes the most
 * open of a few candidates, so large flakes, which catch the eye, never
 * gather in clusters, and a zoomed-out view, which shows more of the plane,
 * shows no clump either.
 *
 * Positions come from the plane's seed in a fixed draw order, so the dark and
 * light schemes, which share seeds, place the same flecks.
 */
export function driftFlecks(plane: DriftPlaneSpec): DriftFleck[] {
  const random = mulberry32(plane.seed);
  const area = (plane.period * plane.period) / 1e6;
  const flecks: DriftFleck[] = [];
  for (const kind of plane.classes) {
    const count = Math.round(kind.density * area);
    const placed: { x: number; y: number }[] = [];
    for (let index = 0; index < count; index++) {
      const size = within(random, kind.size);
      const aspect = within(random, kind.aspect);
      const at =
        kind.spacing === "even"
          ? mostOpen(random, placed, plane.period)
          : { x: random() * plane.period, y: random() * plane.period };
      placed.push(at);
      flecks.push({
        ...at,
        rx: size / 2,
        ry: size / 2 / aspect,
        angle: random() * Math.PI,
        alpha: within(random, kind.alpha),
        softness: within(random, kind.softness),
        rim: kind.rim * random(),
        colour: kind.colours[Math.floor(random() * kind.colours.length)] ?? [
          255, 255, 255,
        ],
        grit: Math.floor(random() * 2 ** 31),
        wobble: kind.wobble,
        core: within(random, kind.core),
        halo: kind.halo * random(),
        blend: kind.blend ?? "source-over",
        sheen: kind.sheen ?? 0,
        ...(kind.texture === undefined ? {} : { texture: kind.texture }),
      });
    }
  }
  return flecks;
}

/**
 * Of a few random candidates, the one farthest from every point placed so
 * far, measured across the period's seam so the repeat has no clump either.
 */
function mostOpen(
  random: () => number,
  placed: readonly { x: number; y: number }[],
  period: number
): { x: number; y: number } {
  let best = { x: 0, y: 0 };
  let bestGap = -1;
  for (let candidate = 0; candidate < SPACED_CANDIDATES; candidate++) {
    const x = random() * period;
    const y = random() * period;
    let gap = Number.POSITIVE_INFINITY;
    for (const point of placed) {
      const dx = Math.abs(x - point.x);
      const dy = Math.abs(y - point.y);
      gap = Math.min(
        gap,
        Math.hypot(Math.min(dx, period - dx), Math.min(dy, period - dy))
      );
    }
    if (gap > bestGap) {
      best = { x, y };
      bestGap = gap;
    }
  }
  return best;
}
