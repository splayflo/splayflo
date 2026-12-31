/** Average brightness of RGBA sRGB bytes, 0–1, by Rec. 709 weights. */
export function meanLuminance(pixels: Uint8ClampedArray): number {
  if (pixels.length === 0 || pixels.length % 4 !== 0) {
    throw new Error("Pixels must be complete RGBA quadruples.");
  }
  let total = 0;
  for (let offset = 0; offset < pixels.length; offset += 4) {
    total +=
      0.2126 * (pixels[offset] ?? 0) +
      0.7152 * (pixels[offset + 1] ?? 0) +
      0.0722 * (pixels[offset + 2] ?? 0);
  }
  return total / (pixels.length / 4) / 255;
}
