import { Buffer } from "node:buffer";

type Dimensions = { width: number; height: number };

const RIFF_HEADER_BYTES = 12;
const CHUNK_HEADER_BYTES = 8;
const VP8X_DATA_BYTES = 10;
const ANMF_HEADER_BYTES = 16;

export function isAnimatedWebp(bytes: Uint8Array): boolean {
  return (
    String.fromCharCode(...bytes.subarray(12, 16)) === "VP8X" &&
    Math.floor((bytes[20] ?? 0) / 2) % 2 === 1
  );
}

function readChunk(view: DataView, offset: number, end: number) {
  const start = offset + CHUNK_HEADER_BYTES;
  if (start > end) {
    return;
  }
  const length = view.getUint32(offset + 4, true);
  const next = start + length + (length % 2);
  if (next > end || (length % 2 !== 0 && view.getUint8(next - 1) !== 0)) {
    return;
  }
  const tag = String.fromCharCode(
    view.getUint8(offset),
    view.getUint8(offset + 1),
    view.getUint8(offset + 2),
    view.getUint8(offset + 3)
  );
  return { tag, start, length, next };
}

function uint24(view: DataView, offset: number): number {
  return view.getUint16(offset, true) + view.getUint8(offset + 2) * 65_536;
}

async function decodeFrame(
  bytes: Uint8Array,
  view: DataView,
  start: number,
  length: number,
  canvas: Dimensions
): Promise<boolean> {
  if (length < ANMF_HEADER_BYTES) {
    return false;
  }
  const x = uint24(view, start) * 2;
  const y = uint24(view, start + 3) * 2;
  const width = uint24(view, start + 6) + 1;
  const height = uint24(view, start + 9) + 1;
  if (x + width > canvas.width || y + height > canvas.height) {
    return false;
  }

  let alphaAt: number | undefined;
  let pixelsAt: number | undefined;
  let pixelsEnd = 0;
  const end = start + length;
  for (let offset = start + ANMF_HEADER_BYTES; offset < end; ) {
    const chunk = readChunk(view, offset, end);
    if (!chunk) {
      return false;
    }
    if (chunk.tag === "ALPH") {
      if (
        alphaAt !== undefined ||
        pixelsAt !== undefined ||
        chunk.length === 0
      ) {
        return false;
      }
      alphaAt = offset;
    } else if (chunk.tag === "VP8 " || chunk.tag === "VP8L") {
      if (
        pixelsAt !== undefined ||
        (chunk.tag === "VP8L" && alphaAt !== undefined)
      ) {
        return false;
      }
      pixelsAt = offset;
      pixelsEnd = chunk.next;
    }
    offset = chunk.next;
  }
  if (pixelsAt === undefined) {
    return false;
  }

  // Bun decodes still WebP images. Wrap the original frame chunks for a
  // pixel decode, adding a static VP8X header when there is a separate alpha plane.
  const frame = bytes.subarray(alphaAt ?? pixelsAt, pixelsEnd);
  const extendedBytes =
    alphaAt === undefined ? 0 : CHUNK_HEADER_BYTES + VP8X_DATA_BYTES;
  const headerBytes = RIFF_HEADER_BYTES + extendedBytes;
  const still = Buffer.alloc(headerBytes + frame.length);
  still.write("RIFF");
  still.writeUInt32LE(still.length - CHUNK_HEADER_BYTES, 4);
  still.write("WEBP", 8);
  if (alphaAt !== undefined) {
    still.write("VP8X", 12);
    still.writeUInt32LE(VP8X_DATA_BYTES, 16);
    still[20] = 0x10;
    still.writeUIntLE(width - 1, 24, 3);
    still.writeUIntLE(height - 1, 27, 3);
  }
  still.set(frame, headerBytes);
  const image = new Bun.Image(still, { autoOrient: true });
  await image.png({ compressionLevel: 1 }).toBuffer();
  return image.width === width && image.height === height;
}

/** Validate every image frame and return the animation's presentation canvas. */
export async function measureAnimatedWebp(
  bytes: Uint8Array
): Promise<Dimensions | undefined> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const header = readChunk(view, RIFF_HEADER_BYTES, bytes.length);
  if (
    header?.tag !== "VP8X" ||
    header.length !== VP8X_DATA_BYTES ||
    view.getUint32(4, true) + CHUNK_HEADER_BYTES !== bytes.length
  ) {
    return;
  }
  const canvas = { width: uint24(view, 24) + 1, height: uint24(view, 27) + 1 };
  if (canvas.width * canvas.height > 0xff_ff_ff_ff) {
    return;
  }
  let animation = false;
  let frame = false;
  for (let offset = header.next; offset < bytes.length; ) {
    const chunk = readChunk(view, offset, bytes.length);
    if (!chunk) {
      return;
    }
    if (chunk.tag === "ANIM") {
      if (animation || chunk.length !== 6) {
        return;
      }
      animation = true;
    } else if (chunk.tag === "ANMF") {
      if (
        !(
          animation &&
          (await decodeFrame(bytes, view, chunk.start, chunk.length, canvas))
        )
      ) {
        return;
      }
      frame = true;
    } else if (["VP8X", "ALPH", "VP8 ", "VP8L"].includes(chunk.tag)) {
      return;
    }
    offset = chunk.next;
  }
  return frame ? canvas : undefined;
}
