import type { DriftMistSpec } from "@/components/NodeUI/CanvasTheme/types";
import { createFbm } from "./createFbm";
import { matchQuantiles } from "./matchQuantiles";
import { sampleFbm } from "./sampleFbm";

/** The warp is smooth, so it is sampled every this many texels and interpolated. */
const WARP_STEP = 8;

/**
 * Lightness of the mist, one value per texel, row-major over a square tile.
 *
 * A domain-warped fBm gives the clouds their shape: the broadest octave spans
 * half the tile, so the bright mist and the dark lanes between it are as large
 * as a screen, which is what reads as airy rather than as noise. The values
 * are then matched to the measured lightness histogram, so contrast never
 * depends on how the noise happened to fall.
 */
export function driftMistLightness(spec: DriftMistSpec): Float32Array {
  const size = spec.texels;
  const main = createFbm({
    period: spec.basePeriod,
    octaves: spec.octaves,
    persistence: spec.persistence,
    seed: spec.seed,
  });
  const warpX = createFbm({
    period: spec.warpPeriod,
    octaves: spec.warpOctaves,
    persistence: 0.5,
    seed: spec.seed + 101,
  });
  const warpY = createFbm({
    period: spec.warpPeriod,
    octaves: spec.warpOctaves,
    persistence: 0.5,
    seed: spec.seed + 211,
  });
  const grid = Math.ceil(size / WARP_STEP);
  const shiftX = new Float32Array(grid * grid);
  const shiftY = new Float32Array(grid * grid);
  for (let row = 0; row < grid; row++) {
    for (let column = 0; column < grid; column++) {
      const u = (column * WARP_STEP) / size;
      const v = (row * WARP_STEP) / size;
      shiftX[row * grid + column] = sampleFbm(warpX, u, v) * spec.warp;
      shiftY[row * grid + column] = sampleFbm(warpY, u, v) * spec.warp;
    }
  }
  const values = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const v = (y + 0.5) / size;
    const gy = y / WARP_STEP;
    const row0 = Math.floor(gy);
    const fy = gy - row0;
    const top = (row0 % grid) * grid;
    const bottom = ((row0 + 1) % grid) * grid;
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const gx = x / WARP_STEP;
      const column0 = Math.floor(gx);
      const fx = gx - column0;
      const left = column0 % grid;
      const right = (column0 + 1) % grid;
      values[y * size + x] = sampleFbm(
        main,
        u + bilinear(shiftX, top, bottom, left, right, fx, fy),
        v + bilinear(shiftY, top, bottom, left, right, fx, fy)
      );
    }
  }
  return matchQuantiles(values, spec.quantiles);
}

function bilinear(
  grid: Float32Array,
  top: number,
  bottom: number,
  left: number,
  right: number,
  fx: number,
  fy: number
): number {
  const upper =
    (grid[top + left] ?? 0) * (1 - fx) + (grid[top + right] ?? 0) * fx;
  const lower =
    (grid[bottom + left] ?? 0) * (1 - fx) + (grid[bottom + right] ?? 0) * fx;
  return upper * (1 - fy) + lower * fy;
}
