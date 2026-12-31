import type { Oklab } from "./types";

function gamma(value: number): number {
  const clamped = Math.min(1, Math.max(0, value));
  return clamped <= 0.003_130_8
    ? clamped * 12.92
    : 1.055 * clamped ** (1 / 2.4) - 0.055;
}

function byte(value: number): string {
  return Math.round(gamma(value) * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

/** OKLab to `#RRGGBB`, clipping colors outside sRGB to its edge. */
export function oklabToHex([lightness, a, b]: Oklab): string {
  const l = (lightness + 0.396_337_777_4 * a + 0.215_803_757_3 * b) ** 3;
  const m = (lightness - 0.105_561_345_8 * a - 0.063_854_172_8 * b) ** 3;
  const s = (lightness - 0.089_484_177_5 * a - 1.291_485_548 * b) ** 3;
  return `#${byte(4.076_741_662_1 * l - 3.307_711_591_3 * m + 0.230_969_929_2 * s)}${byte(-1.268_438_004_6 * l + 2.609_757_401_1 * m - 0.341_319_396_5 * s)}${byte(-0.004_196_086_3 * l - 0.703_418_614_7 * m + 1.707_614_701 * s)}`;
}
