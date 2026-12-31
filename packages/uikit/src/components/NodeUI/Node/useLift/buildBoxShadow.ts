import type { NodeShadowEndpoint } from "../Node.constants";

const clamp01 = (n: number): number => Math.min(1, Math.max(0, n));
const lerp = (from: number, to: number, t: number): number =>
  from + (to - from) * t;
/** Round to at most 2 decimals, dropping trailing zeros (0.29, not 0.290000001). */
const round = (n: number): number => Math.round(n * 100) / 100;

/**
 * Compose a single-layer `box-shadow` string for a given lift scalar (0 = idle,
 * 1 = lifted), interpolating offsetY, blur, and opacity between the two endpoints.
 * The shadow color is fixed (black); only its alpha animates.
 */
export function buildBoxShadow(
  lift: number,
  idle: NodeShadowEndpoint,
  lifted: NodeShadowEndpoint
): string {
  const t = clamp01(lift);
  const offsetY = round(lerp(idle.offsetY, lifted.offsetY, t));
  const blur = round(lerp(idle.blur, lifted.blur, t));
  const opacity = round(lerp(idle.opacity, lifted.opacity, t));
  return `0px ${offsetY}px ${blur}px 0px oklch(0 0 0 / ${opacity})`;
}
