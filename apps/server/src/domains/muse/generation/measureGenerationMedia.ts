import type { Blob } from "node:buffer";
import type { GenerationKind, StoredMediaType } from "@splayflo/wire";
import { readImageAlpha } from "@/core/llm/contracts/readImageAlpha";
import { MEDIA_SNIFF_BYTES } from "@/domains/muse/constants";
import { readGlbJson } from "@/domains/muse/artifacts/readGlbJson";
import { isRecord } from "@/types/typeguards";
import { sniffMediaMime } from "@/utils/sniffMediaMime";
import { isAnimatedWebp, measureAnimatedWebp } from "./measureAnimatedWebp";
import {
  type MeasuredTimedMedia,
  measureTimedMedia,
} from "./measureTimedMedia";
import {
  type GenerationMediaMeasurementFailure,
  INVALID_GENERATION_MEDIA as INVALID,
  readGenerationMediaBytes,
  UNREADABLE_GENERATION_MEDIA as UNREADABLE,
} from "./readGenerationMediaBytes";

type RasterMime = Extract<StoredMediaType, `image/${string}`>;
type ModelMime = "model/gltf-binary" | "application/vnd.autodesk.fbx";
type FileFacts = { assetId: string; size: number; name: string };
type Dimensions = { width: number; height: number };

type MeasuredMedia =
  | (FileFacts &
      (
        | ({ kind: "image"; mime: RasterMime } & Dimensions)
        | { kind: "model"; mime: ModelMime }
      ))
  | MeasuredTimedMedia;

export type GenerationMediaMeasurement =
  | { ok: true; media: MeasuredMedia }
  | GenerationMediaMeasurementFailure;

const GLB_JSON_CHUNK = 0x4e_4f_53_4a;
const GLB_BIN_CHUNK = 0x00_4e_49_42;
const FBX_HEADER_BYTES = 27;
const FBX_FOOTER_BYTES = 160;
const FBX_FOOTER_END = [
  0xf8, 0x5a, 0x8c, 0x6a, 0xde, 0xf5, 0xd9, 0x7e, 0xec, 0xe9, 0x0c, 0xe3, 0x75,
  0x8f, 0x29, 0x0b,
];
const FBX_SCALAR_BYTES = new Map([
  ["C", 1],
  ["Y", 2],
  ["I", 4],
  ["F", 4],
  ["D", 8],
  ["L", 8],
]);
const FBX_ARRAY_ELEMENT_BYTES = new Map([
  ["b", 1],
  ["c", 1],
  ["f", 4],
  ["i", 4],
  ["d", 8],
  ["l", 8],
]);

/** The v2 header is already sniffed. Check the declared length and chunk framing. */
function hasGlbContainer(bytes: Uint8Array): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    bytes.length < 20 ||
    view.getUint32(8, true) !== bytes.length ||
    view.getUint32(16, true) !== GLB_JSON_CHUNK
  ) {
    return false;
  }
  const jsonEnd = 20 + view.getUint32(12, true);
  let binLength: number | undefined;
  for (let offset = 12; offset < bytes.length; ) {
    if (offset + 8 > bytes.length) {
      return false;
    }
    const length = view.getUint32(offset, true);
    const type = view.getUint32(offset + 4, true);
    if (type === GLB_JSON_CHUNK && offset !== 12) {
      return false;
    }
    if (type === GLB_BIN_CHUNK) {
      if (offset !== jsonEnd) {
        return false;
      }
      binLength = length;
    }
    offset += 8 + length;
    if (length % 4 !== 0 || offset > bytes.length) {
      return false;
    }
  }
  return readGlbJson(bytes.subarray(20, jsonEnd), binLength) !== null;
}

function fbxPropertySize(view: DataView, offset: number, end: number) {
  const type = String.fromCharCode(view.getUint8(offset));
  const scalar = FBX_SCALAR_BYTES.get(type);
  if (scalar !== undefined) {
    return 1 + scalar;
  }
  if ((type === "R" || type === "S") && offset + 5 <= end) {
    return 5 + view.getUint32(offset + 1, true);
  }
  const element = FBX_ARRAY_ELEMENT_BYTES.get(type);
  if (element === undefined || offset + 13 > end) {
    return;
  }
  const encoding = view.getUint32(offset + 5, true);
  if (encoding === 0) {
    return 13 + element * view.getUint32(offset + 1, true);
  }
  if (encoding === 1) {
    return 13 + view.getUint32(offset + 9, true);
  }
}

function hasFbxProperties(
  view: DataView,
  start: number,
  end: number,
  count: number
): boolean {
  let offset = start;
  for (let remaining = count; remaining > 0; remaining--) {
    if (offset >= end) {
      return false;
    }
    const size = fbxPropertySize(view, offset, end);
    if (size === undefined || offset + size > end) {
      return false;
    }
    offset += size;
  }
  return offset === end;
}

/** Check the binary FBX envelope and property framing within each parent. */
function hasFbxContainer(bytes: Uint8Array): boolean {
  const footerAt = bytes.length - FBX_FOOTER_END.length;
  if (
    bytes.length < FBX_HEADER_BYTES + FBX_FOOTER_BYTES ||
    bytes[21] !== 0x1a ||
    bytes[22] !== 0 ||
    !FBX_FOOTER_END.every((byte, index) => bytes[footerAt + index] === byte)
  ) {
    return false;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const version = view.getUint32(23, true);
  if (version < 6400) {
    return false;
  }
  // FBX 7500 widened all three node words from 32 to 64 bits.
  const wordBytes = version >= 7500 ? 8 : 4;
  const readWord = (offset: number) =>
    wordBytes === 8
      ? Number(view.getBigUint64(offset, true))
      : view.getUint32(offset, true);
  const headerBytes = wordBytes * 3 + 1;
  const nodesEnd = bytes.length - FBX_FOOTER_BYTES;
  const parentEnds: number[] = [];
  for (let offset = FBX_HEADER_BYTES; ; ) {
    const parentEnd = parentEnds.at(-1);
    if (offset === parentEnd) {
      parentEnds.pop();
      continue;
    }
    const limit = parentEnd ?? nodesEnd;
    if (offset + headerBytes > limit) {
      return false;
    }
    const end = readWord(offset);
    if (end === 0) {
      const next = offset + headerBytes;
      if (!bytes.subarray(offset, next).every((byte) => byte === 0)) {
        return false;
      }
      if (parentEnd === undefined) {
        return offset > FBX_HEADER_BYTES;
      }
      if (next !== parentEnd) {
        return false;
      }
      offset = next;
      continue;
    }
    const nameLength = view.getUint8(offset + headerBytes - 1);
    const propertyCount = readWord(offset + wordBytes);
    const propertyBytes = readWord(offset + wordBytes * 2);
    const propertyStart = offset + headerBytes + nameLength;
    const propertyEnd = propertyStart + propertyBytes;
    if (
      nameLength === 0 ||
      end < propertyEnd ||
      end > limit ||
      !hasFbxProperties(view, propertyStart, propertyEnd, propertyCount)
    ) {
      return false;
    }
    if (propertyEnd < end) {
      parentEnds.push(end);
    }
    offset = propertyEnd;
  }
}

async function decodeRaster(bytes: Uint8Array): Promise<Dimensions> {
  const image = new Bun.Image(bytes, { autoOrient: true });
  // A full decode validates the pixels and exposes the output geometry.
  // The temporary encoding never becomes the stored result.
  await image.png({ compressionLevel: 1 }).toBuffer();
  return { width: image.width, height: image.height };
}

async function measureRaster(
  bytes: Uint8Array,
  mime: RasterMime,
  facts: FileFacts
): Promise<GenerationMediaMeasurement> {
  const animated = mime === "image/webp" && isAnimatedWebp(bytes);
  if (!animated) {
    try {
      // Reject incomplete framing that the decoder may tolerate, such as
      // a JPEG without its end marker.
      readImageAlpha(bytes, mime);
    } catch {
      return INVALID;
    }
  }
  try {
    const dimensions = animated
      ? await measureAnimatedWebp(bytes)
      : await decodeRaster(bytes);
    if (dimensions === undefined) {
      return INVALID;
    }
    const { width, height } = dimensions;
    if (
      !(
        Number.isInteger(width) &&
        Number.isInteger(height) &&
        width > 0 &&
        height > 0
      )
    ) {
      return INVALID;
    }
    return {
      ok: true,
      media: { ...facts, kind: "image", mime, width, height },
    };
  } catch (cause) {
    const code = isRecord(cause) ? cause.code : undefined;
    return code === "ERR_IMAGE_DECODE_FAILED" ||
      code === "ERR_IMAGE_UNKNOWN_FORMAT" ||
      code === "ERR_IMAGE_TOO_MANY_PIXELS"
      ? INVALID
      : UNREADABLE;
  }
}

/** Measure a readable, already owned result. The optional hash binds it to the retained artifact. */
export async function measureGenerationMedia(args: {
  kind: Exclude<GenerationKind, "text">;
  file: Blob;
  name: string;
  expectedHash?: string;
  outputMime?: string;
}): Promise<GenerationMediaMeasurement> {
  const { kind, file, name, expectedHash, outputMime } = args;
  if (kind === "audio" || kind === "video") {
    return measureTimedMedia({ ...args, kind });
  }
  const snapshot = await readGenerationMediaBytes(file);
  if (!snapshot.ok) {
    return snapshot;
  }
  const { bytes } = snapshot;
  const assetId = new Bun.CryptoHasher("sha256").update(bytes).digest("hex");
  if (expectedHash !== undefined && expectedHash !== assetId) {
    return UNREADABLE;
  }
  const mime = sniffMediaMime(bytes.subarray(0, MEDIA_SNIFF_BYTES));
  if (outputMime !== undefined && outputMime !== mime) {
    return INVALID;
  }
  const facts = { assetId, size: bytes.length, name };
  if (
    kind === "image" &&
    (mime === "image/png" || mime === "image/jpeg" || mime === "image/webp")
  ) {
    return measureRaster(bytes, mime, facts);
  }
  if (
    kind === "model" &&
    ((mime === "model/gltf-binary" && hasGlbContainer(bytes)) ||
      (mime === "application/vnd.autodesk.fbx" && hasFbxContainer(bytes)))
  ) {
    return { ok: true, media: { ...facts, kind, mime } };
  }
  return INVALID;
}
