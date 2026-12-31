import { encodePng, type Rgb } from "./encodePng";

// ColorBrewer/Matplotlib Spectral sRGB stops, from the captured depth preview references.
const SPECTRAL: readonly Rgb[] = [
  { r: 158, g: 1, b: 66 },
  { r: 213, g: 62, b: 79 },
  { r: 244, g: 109, b: 67 },
  { r: 253, g: 174, b: 97 },
  { r: 254, g: 224, b: 139 },
  { r: 255, g: 255, b: 191 },
  { r: 230, g: 245, b: 152 },
  { r: 171, g: 221, b: 164 },
  { r: 102, g: 194, b: 165 },
  { r: 50, g: 136, b: 189 },
  { r: 94, g: 79, b: 162 },
];

/** Illustrative depth only: near red at left, far blue at right, deterministic interior bands. */
export function renderMockDepthImage(
  width: number,
  height: number,
  seed = 0
): Uint8Array {
  return encodePng(width, height, (x, y) => {
    const depth = width <= 1 ? 0 : x / (width - 1);
    const wave =
      Math.sin((y / Math.max(height, 1)) * Math.PI * 2 + (seed % 31)) *
      0.035 *
      Math.sin(depth * Math.PI);
    const at = Math.max(0, Math.min(10, (depth + wave) * 10));
    const low = SPECTRAL[Math.floor(at)];
    const high = SPECTRAL[Math.min(10, Math.floor(at) + 1)];
    if (!(low && high)) {
      throw new Error("Spectral stop is missing");
    }
    const weight = at - Math.floor(at);
    return {
      r: Math.round(low.r + (high.r - low.r) * weight),
      g: Math.round(low.g + (high.g - low.g) * weight),
      b: Math.round(low.b + (high.b - low.b) * weight),
    };
  });
}
