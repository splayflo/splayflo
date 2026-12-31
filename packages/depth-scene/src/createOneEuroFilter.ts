import type { OneEuroSettings } from "./types";

type Last = { x: number; dx: number; t: number };

function smoothing(dt: number, cutoff: number): number {
  return 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
}

/** A One Euro filter: still signals come out stiller, fast ones keep up. Time is in milliseconds. */
export function createOneEuroFilter(settings: OneEuroSettings): {
  filter(x: number, timeMs: number): number;
  reset(): void;
} {
  let last: Last | null = null;
  return {
    reset() {
      last = null;
    },
    filter(x, timeMs) {
      if (!last) {
        last = { x, dx: 0, t: timeMs };
        return x;
      }
      const dt = Math.max(1e-3, (timeMs - last.t) / 1000);
      const dx = (x - last.x) / dt;
      const dxHat = last.dx + smoothing(dt, settings.dCutoff) * (dx - last.dx);
      const cutoff = settings.minCutoff + settings.beta * Math.abs(dxHat);
      const xHat = last.x + smoothing(dt, cutoff) * (x - last.x);
      last = { x: xHat, dx: dxHat, t: timeMs };
      return xHat;
    },
  };
}
