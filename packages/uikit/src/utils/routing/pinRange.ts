import type { FreeRange } from "./types";

/** A range that holds a member exactly where it is. */
export function pinRange(coord: number): FreeRange {
  return { cardLo: coord, cardHi: coord, runLo: coord, runHi: coord };
}
