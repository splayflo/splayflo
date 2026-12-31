import { encodePng } from "./encodePng";
/** A deterministic mask with a genuine opening; illustrative, not inferred. */
export function renderMockMask(width: number, height: number): Uint8Array {
  return encodePng(width, height, (x, y) => {
    const u = x / width;
    const v = y / height;
    const outer = u > 0.2 && u < 0.8 && v > 0.2 && v < 0.8;
    const hole = u > 0.4 && u < 0.6 && v > 0.35 && v < 0.6;
    const value = outer && !hole ? 255 : 0;
    return { r: value, g: value, b: value };
  });
}
