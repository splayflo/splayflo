import { isAnimatedWebp } from "@/domains/muse/generation/measureAnimatedWebp";
import {
  readPngChunks,
  SEGMENT_MAX_PIXELS,
  validSegmentSize,
} from "./segmentRaster";

function orientedExif(exif: Uint8Array): boolean {
  const hasExifPrefix =
    String.fromCharCode(...exif.subarray(0, 6)) === "Exif\u0000\u0000";
  const start = hasExifPrefix ? 6 : 0;
  if (exif.length < start + 8) {
    return false;
  }
  const view = new DataView(
    exif.buffer,
    exif.byteOffset + start,
    exif.byteLength - start
  );
  const endian = view.getUint16(0);
  if (endian !== 0x49_49 && endian !== 0x4d_4d) {
    return false;
  }
  const little = endian === 0x49_49;
  const ifd = view.getUint32(4, little);
  if (view.getUint16(2, little) !== 42 || ifd + 2 > view.byteLength) {
    return false;
  }
  const entries = view.getUint16(ifd, little);
  for (
    let i = 0, at = ifd + 2;
    i < entries && at + 12 <= view.byteLength;
    i++, at += 12
  ) {
    if (
      view.getUint16(at, little) === 0x1_12 &&
      view.getUint16(at + 2, little) === 3 &&
      view.getUint32(at + 4, little) === 1
    ) {
      const orientation = view.getUint16(at + 8, little);
      if (orientation >= 2 && orientation <= 8) {
        return true;
      }
    }
  }
  return false;
}

function orientedJpeg(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 2;
  while (at + 4 <= bytes.length && bytes[at] === 255) {
    const marker = bytes[at + 1];
    if (marker === 255) {
      at += 1;
      continue;
    }
    if (marker === 0xda || marker === 0xd9) {
      break;
    }
    const size = view.getUint16(at + 2);
    const end = at + 2 + size;
    if (size < 2 || end > bytes.length) {
      break;
    }
    if (
      marker === 0xe1 &&
      String.fromCharCode(...bytes.subarray(at + 4, at + 10)) ===
        "Exif\u0000\u0000" &&
      orientedExif(bytes.subarray(at + 4, end))
    ) {
      return true;
    }
    at = end;
  }
  return false;
}

function transformedWebp(bytes: Uint8Array) {
  if (isAnimatedWebp(bytes)) {
    return true;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  for (let at = 12; at + 8 <= bytes.length; ) {
    const tag = String.fromCharCode(...bytes.subarray(at, at + 4));
    const size = view.getUint32(at + 4, true);
    const end = at + 8 + size;
    if (end > bytes.length) {
      break;
    }
    if (
      tag === "ANIM" ||
      tag === "ANMF" ||
      (tag === "EXIF" && orientedExif(bytes.subarray(at + 8, end)))
    ) {
      return true;
    }
    at = end + (size % 2);
  }
  return false;
}

export function transformedPng(bytes: Uint8Array) {
  for (const { tag, data } of readPngChunks(bytes)) {
    if (tag === "acTL" || (tag === "eXIf" && orientedExif(data))) {
      return true;
    }
  }
  return false;
}

export async function checkSegmentSource(bytes: Uint8Array, mime: string) {
  const transformed =
    mime === "image/png"
      ? transformedPng(bytes)
      : mime === "image/webp"
        ? transformedWebp(bytes)
        : orientedJpeg(bytes);
  if (transformed) {
    return "segment_image_upright";
  }
  const image = new Bun.Image(bytes, {
    autoOrient: false,
    maxPixels: SEGMENT_MAX_PIXELS,
  });
  const metadata = await image.metadata();
  if (!validSegmentSize(metadata.width, metadata.height)) {
    return "segment_image_dimensions";
  }
  return { image, metadata };
}
