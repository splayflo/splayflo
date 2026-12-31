import type { DriftMistSpec } from "@/components/NodeUI/CanvasTheme/types";

/** Opaque RGBA for `ImageData`, each channel a line over the mist's lightness. */
export function driftMistPixels(
  spec: DriftMistSpec,
  lightness: Float32Array
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(lightness.length * 4);
  const [red, green, blue] = spec.colour;
  for (let index = 0; index < lightness.length; index++) {
    const value = lightness[index] ?? 0;
    pixels[index * 4] = red[0] * value + red[1];
    pixels[index * 4 + 1] = green[0] * value + green[1];
    pixels[index * 4 + 2] = blue[0] * value + blue[1];
    pixels[index * 4 + 3] = 255;
  }
  return pixels;
}
