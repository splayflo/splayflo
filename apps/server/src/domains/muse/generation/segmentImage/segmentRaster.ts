import { deflateSync, inflateSync } from "node:zlib";
import { PNG_SIGNATURE, pngChunk } from "@/utils/pngChunk";

export const SEGMENT_MAX_PIXELS = 16_777_216;
const MAX_AXIS = 16_383;
const CHANNELS = 4;
const NORMALIZED_HEADER = [8, 6, 0, 0, 0];

export function validSegmentSize(width: number, height: number) {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width > 0 &&
    height > 0 &&
    width <= MAX_AXIS &&
    height <= MAX_AXIS &&
    width * height <= SEGMENT_MAX_PIXELS
  );
}

export function* readPngChunks(bytes: Uint8Array) {
  if (
    bytes.length < PNG_SIGNATURE.length ||
    !PNG_SIGNATURE.every((byte, index) => bytes[index] === byte)
  ) {
    throw new Error("Invalid PNG signature");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = PNG_SIGNATURE.length;
  while (offset + 12 <= bytes.length) {
    const length = view.getUint32(offset);
    const start = offset + 8;
    const end = start + length;
    if (end + 4 > bytes.length) {
      break;
    }
    const tag = String.fromCharCode(...bytes.subarray(offset + 4, start));
    yield {
      tag,
      data: bytes.subarray(start, end),
      framed: bytes.subarray(offset, end + 4),
    };
    offset = end + 4;
    if (tag === "IEND" && offset === bytes.length) {
      return;
    }
  }
  throw new Error("Invalid PNG chunk framing");
}

function paeth(left: number, above: number, upperLeft: number) {
  const estimate = left + above - upperLeft;
  const dl = Math.abs(estimate - left);
  const da = Math.abs(estimate - above);
  const du = Math.abs(estimate - upperLeft);
  if (dl <= da && dl <= du) {
    return left;
  }
  return da <= du ? above : upperLeft;
}

/** Decode the specific noninterlaced RGBA format produced by Bun. */
export function readNormalizedPng(bytes: Uint8Array) {
  const chunks = [...readPngChunks(bytes)];
  const header = chunks[0];
  if (
    header?.tag !== "IHDR" ||
    header.data.length !== 13 ||
    !NORMALIZED_HEADER.every((field, index) => header.data[8 + index] === field)
  ) {
    throw new Error("Unsupported normalized PNG format");
  }
  const view = new DataView(header.data.buffer, header.data.byteOffset, 13);
  const width = view.getUint32(0);
  const height = view.getUint32(4);
  if (!validSegmentSize(width, height)) {
    throw new Error("Unsupported image dimensions");
  }
  const stride = width * CHANNELS + 1;
  const expected = stride * height;
  const compressed = chunks
    .filter(({ tag }) => tag === "IDAT")
    .map(({ data }) => data);
  const rows = inflateSync(Buffer.concat(compressed), {
    maxOutputLength: expected,
  });
  if (rows.length !== expected) {
    throw new Error("Incomplete PNG raster");
  }
  // Decode in place. The byte before each row is then reused as filter zero.
  for (let y = 0; y < height; y++) {
    const row = y * stride;
    const filter = rows[row];
    rows[row] = 0;
    if (filter === 0) {
      continue;
    }
    if (filter > 4) {
      throw new Error("Invalid PNG scanline filter");
    }
    for (let x = 1; x < stride; x++) {
      const offset = row + x;
      const left = x > CHANNELS ? rows[offset - CHANNELS] : 0;
      const above = y > 0 ? rows[offset - stride] : 0;
      const upperLeft =
        x > CHANNELS && y > 0 ? rows[offset - stride - CHANNELS] : 0;
      const prediction =
        filter === 1
          ? left
          : filter === 2
            ? above
            : filter === 3
              ? Math.floor((left + above) / 2)
              : paeth(left, above, upperLeft);
      rows[offset] += prediction;
    }
  }
  return {
    width,
    height,
    stride,
    rows,
    header: header.framed,
    profile: chunks.find(({ tag }) => tag === "iCCP")?.framed,
  };
}

export function encodeSegmentPng(raster: ReturnType<typeof readNormalizedPng>) {
  return Buffer.concat([
    PNG_SIGNATURE,
    raster.header,
    ...(raster.profile ? [raster.profile] : []),
    pngChunk("IDAT", deflateSync(raster.rows, { level: 1 })),
    pngChunk("IEND", new Uint8Array(0)),
  ]);
}

export async function normalizeSegmentRaster(input: Uint8Array | Blob) {
  const codec = new Bun.Image(input, {
    autoOrient: false,
    maxPixels: SEGMENT_MAX_PIXELS,
  });
  const dimensions = await codec.metadata();
  if (!validSegmentSize(dimensions.width, dimensions.height)) {
    throw new Error("Unsupported image dimensions");
  }
  return readNormalizedPng(
    await codec.png({ palette: false, compressionLevel: 1 }).bytes()
  );
}
