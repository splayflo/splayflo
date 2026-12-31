import type { ColourAdjustment } from "@/components/Compositor/types";

const clamp = (value: number) => Math.min(255, Math.max(0, value));

/**
 * CSS brightness(1+b), contrast(1+c), saturate(1+s), in that order, on RGB.
 * The saturate matrix is the Filter Effects Module's.
 *
 * Brightness and contrast act on one channel at a time, so they are worked out
 * once per channel value (256 of them) rather than once per pixel channel.
 * Only the saturate matrix, which mixes the three channels, runs per pixel; its
 * result goes straight into the clamped array, which clamps and rounds.
 */
export function adjustPixels(
  data: Uint8ClampedArray,
  { brightness, contrast, saturation }: ColourAdjustment
): void {
  const b = 1 + brightness;
  const c = 1 + contrast;
  const s = 1 + saturation;
  const curve = new Float64Array(256);
  for (let value = 0; value < 256; value += 1) {
    curve[value] = clamp((clamp(value * b) - 127.5) * c + 127.5);
  }
  const rr = 0.213 + 0.787 * s;
  const rg = 0.715 - 0.715 * s;
  const rb = 0.072 - 0.072 * s;
  const gr = 0.213 - 0.213 * s;
  const gg = 0.715 + 0.285 * s;
  const gb = 0.072 - 0.072 * s;
  const br = 0.213 - 0.213 * s;
  const bg = 0.715 - 0.715 * s;
  const bb = 0.072 + 0.928 * s;
  for (let index = 0; index < data.length; index += 4) {
    const red = curve[data[index] ?? 0] ?? 0;
    const green = curve[data[index + 1] ?? 0] ?? 0;
    const blue = curve[data[index + 2] ?? 0] ?? 0;
    data[index] = rr * red + rg * green + rb * blue;
    data[index + 1] = gr * red + gg * green + gb * blue;
    data[index + 2] = br * red + bg * green + bb * blue;
  }
}
