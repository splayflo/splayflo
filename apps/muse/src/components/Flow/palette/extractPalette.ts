import { DEFAULT_SWATCH_COUNT } from "./constants";
import { readSwatchCount } from "./readSwatchCount";

type Color = { red: number; green: number; blue: number };
type ColorBucket = Color & { weight: number };

const DISTINCT_DISTANCE_SQUARED = 48 ** 2;

/** Finds dominant, visually distinct colors from interleaved RGBA bytes. */
export function extractPalette(
  pixels: Uint8ClampedArray | Uint8Array,
  count = DEFAULT_SWATCH_COUNT
): string[] {
  const buckets = new Map<number, ColorBucket>();
  for (let offset = 0; offset + 3 < pixels.length; offset += 4) {
    const alpha = pixels[offset + 3];
    if (alpha === 0) {
      continue;
    }
    const red = pixels[offset];
    const green = pixels[offset + 1];
    const blue = pixels[offset + 2];
    // Each base-16 digit describes the channel's bucket of 16 levels.
    const key =
      Math.floor(red / 16) * 256 +
      Math.floor(green / 16) * 16 +
      Math.floor(blue / 16);
    const bucket = buckets.get(key) ?? { weight: 0, red: 0, green: 0, blue: 0 };
    bucket.weight += alpha;
    bucket.red += red * alpha;
    bucket.green += green * alpha;
    bucket.blue += blue * alpha;
    buckets.set(key, bucket);
  }

  const ranked = [...buckets.entries()]
    .sort(([keyA, a], [keyB, b]) => b.weight - a.weight || keyA - keyB)
    .map(([, { red, green, blue, weight }]) => ({
      red: Math.round(red / weight),
      green: Math.round(green / weight),
      blue: Math.round(blue / weight),
    }));

  const limit = readSwatchCount(count);
  const distinct: Color[] = [];
  const nearby: Color[] = [];
  for (const color of ranked) {
    const differs = distinct.every(
      ({ red, green, blue }) =>
        (red - color.red) ** 2 +
          (green - color.green) ** 2 +
          (blue - color.blue) ** 2 >=
        DISTINCT_DISTANCE_SQUARED
    );
    if (differs) {
      distinct.push(color);
      if (distinct.length === limit) {
        break;
      }
    } else {
      nearby.push(color);
    }
  }

  return [...distinct, ...nearby]
    .slice(0, limit)
    .map(({ red, green, blue }) => {
      const hex = [red, green, blue]
        .map((channel) => channel.toString(16).padStart(2, "0"))
        .join("");
      return `#${hex.toUpperCase()}`;
    });
}
