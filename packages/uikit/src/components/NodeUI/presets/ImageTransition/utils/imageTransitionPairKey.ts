/** Directional and collision-free, even when source IDs contain separators. */
export function imageTransitionPairKey(from: string, to: string): string {
  return JSON.stringify([from, to]);
}
