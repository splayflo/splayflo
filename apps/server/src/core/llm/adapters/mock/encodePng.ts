import { deflateSync } from "node:zlib";
import { PNG_SIGNATURE, pngChunk } from "@/utils/pngChunk";

export type Rgb = { r: number; g: number; b: number };

/**
 * A solid rectangle as PNG bytes. Truecolour RGB, filter type 0 on every row,
 * one IDAT. No border: a mock image that paints its own frame reads as a UI
 * border in the viewer, which is exactly the artifact it gets mistaken for.
 *
 * Hand-rolled rather than pulled from a package: the mock provider must not
 * reach the network, and an image dependency is a larger surface than forty
 * lines of chunk framing.
 */
export function encodePng(
  width: number,
  height: number,
  fill: Rgb | ((x: number, y: number) => Rgb)
): Uint8Array {
  const stride = width * 3 + 1;
  const raw = new Uint8Array(stride * height);

  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x += 1) {
      const at = rowStart + 1 + x * 3;
      const pixel = typeof fill === "function" ? fill(x, y) : fill;
      raw[at] = pixel.r;
      raw[at + 1] = pixel.g;
      raw[at + 2] = pixel.b;
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, width);
  ihdrView.setUint32(4, height);
  ihdr[8] = 8;
  ihdr[9] = 2;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const chunks = [
    PNG_SIGNATURE,
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", new Uint8Array(deflateSync(raw))),
    pngChunk("IEND", new Uint8Array(0)),
  ];

  const png = new Uint8Array(chunks.reduce((sum, c) => sum + c.length, 0));
  let offset = 0;
  for (const c of chunks) {
    png.set(c, offset);
    offset += c.length;
  }
  return png;
}
