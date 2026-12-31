import { TONE_THRESHOLDS } from "./constants";
import { hexToOklab } from "./hexToOklab";
import type { ColorTone } from "./types";

/** Where a color sits in the picture's range: shadows, midtones or highlights. */
export function colorTone(hex: string): ColorTone {
  const lightness = hexToOklab(hex)?.[0] ?? 0;
  if (lightness < TONE_THRESHOLDS.shadows) {
    return "shadows";
  }
  return lightness >= TONE_THRESHOLDS.highlights ? "highlights" : "midtones";
}
