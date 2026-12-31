/** Angles share the same visual orientation after any number of full turns. */
export function normalizeImageTransitionDegrees(value: number): number {
  return Number.isFinite(value) ? ((value % 360) + 360) % 360 : 0;
}
