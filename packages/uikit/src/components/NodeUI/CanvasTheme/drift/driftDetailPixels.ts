import type {
  DriftDetailSpec,
  DriftRgb,
} from "@/components/NodeUI/CanvasTheme/types";

const lightnessOf = ([red, green, blue]: DriftRgb) =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;

/**
 * Straight-alpha RGBA for `ImageData`, drawn over the mist with the default
 * `source-over`. A pixel that lightens is the `lift` colour, one that darkens
 * the `sink` colour, with the alpha that moves the reference lightness by
 * the offset.
 *
 * Not an `overlay` blend: overlay scales each channel by itself, so on the
 * petrol mist, where red is near zero, a dust speck came out saturated cyan
 * instead of pale.
 */
export function driftDetailPixels(
  spec: DriftDetailSpec,
  lightness: Float32Array
): Uint8ClampedArray<ArrayBuffer> {
  const pixels = new Uint8ClampedArray(lightness.length * 4);
  const liftRange = Math.abs(lightnessOf(spec.lift) - spec.reference);
  const sinkRange = Math.abs(spec.reference - lightnessOf(spec.sink));
  for (let index = 0; index < lightness.length; index++) {
    const offset = lightness[index] ?? 0;
    const colour = offset >= 0 ? spec.lift : spec.sink;
    const range = offset >= 0 ? liftRange : sinkRange;
    pixels[index * 4] = colour[0];
    pixels[index * 4 + 1] = colour[1];
    pixels[index * 4 + 2] = colour[2];
    pixels[index * 4 + 3] = Math.min(1, Math.abs(offset) / range) * 255;
  }
  return pixels;
}
