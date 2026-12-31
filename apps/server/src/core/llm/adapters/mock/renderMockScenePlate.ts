import { encodePng } from "./encodePng";
/** Matching registered dimensions, deliberately illustrative rather than a fabricated repair. */
export function renderMockScenePlate(
  width: number,
  height: number
): Uint8Array {
  return encodePng(width, height, (x, y) => ({
    r: 70 + Math.round((x / width) * 80),
    g: 80 + Math.round((y / height) * 70),
    b: 120,
  }));
}
