import type { FreeRange } from "./types";

/** The room both ranges allow. Ranges only ever shrink through this. */
export function intersectRanges(a: FreeRange, b: FreeRange): FreeRange {
  return {
    cardLo: Math.max(a.cardLo, b.cardLo),
    cardHi: Math.min(a.cardHi, b.cardHi),
    runLo: Math.max(a.runLo, b.runLo),
    runHi: Math.min(a.runHi, b.runHi),
  };
}
