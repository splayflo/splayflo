import { CORRIDOR } from "./constants";

/**
 * Bucket name for one lane. Buckets are a corridor wide, so a lookup only has
 * to check three of them to cover everything within a corridor of a coordinate.
 */
export function occupancyKey(vertical: boolean, coord: number): string {
  return `${vertical ? "V" : "H"}:${Math.round(coord / CORRIDOR)}`;
}
