import { STORED_MEDIA_TYPES, type StoredMediaType } from "@splayflo/wire";
import { sniffImageMime } from "./sniffImageMime";

/** An MP4 must carry one of these brands, as its major brand or a compatible one. */
const MP4_VIDEO_BRANDS: ReadonlySet<string> = new Set([
  "isom",
  "iso2",
  "iso3",
  "iso4",
  "iso5",
  "iso6",
  "iso7",
  "iso8",
  "iso9",
  "mp41",
  "mp42",
  "avc1",
  "dash",
  "M4V ",
]);

/**
 * Still and animated image brands (HEIF, AVIF). An animated AVIF lists `iso8`
 * beside `avis` and `mif1`, so any of these refuses the file.
 */
const MP4_IMAGE_BRANDS: ReadonlySet<string> = new Set([
  "mif1",
  "mif2",
  "msf1",
  "miaf",
  "avif",
  "avis",
  "heic",
  "heix",
  "hevc",
  "hevx",
  "heim",
  "heis",
  "hevm",
  "hevs",
]);

const EBML_MAGIC = [0x1a, 0x45, 0xdf, 0xa3];
const EBML_DOC_TYPE_ID = [0x42, 0x82];

const asciiAt = (bytes: Uint8Array, start: number, end: number): string =>
  String.fromCharCode(...bytes.subarray(start, end));

/**
 * `ftyp` at byte 4, and its brands read within the box's own size: the major
 * brand at bytes 8-11, the compatible brands after the minor version.
 */
function sniffMp4Mime(
  bytes: Uint8Array
): "audio/mp4" | "video/mp4" | undefined {
  if (bytes.length < 16 || asciiAt(bytes, 4, 8) !== "ftyp") {
    return;
  }
  const boxSize = new DataView(bytes.buffer, bytes.byteOffset).getUint32(0);
  if (boxSize < 16) {
    return;
  }
  const end = Math.min(boxSize, bytes.length);
  const brands = [asciiAt(bytes, 8, 12)];
  for (let offset = 16; offset + 4 <= end; offset += 4) {
    brands.push(asciiAt(bytes, offset, offset + 4));
  }
  if (brands.some((brand) => MP4_IMAGE_BRANDS.has(brand))) {
    return;
  }
  if (brands.includes("M4A ") && !brands.includes("M4V ")) {
    return "audio/mp4";
  }
  return brands.some((brand) => MP4_VIDEO_BRANDS.has(brand))
    ? "video/mp4"
    : undefined;
}

/**
 * An EBML variable-length number at `offset`: its length comes from the
 * first byte's leading zeros. `value` drops the length marker; `raw` keeps
 * it, which is how element ids are written.
 */
function readVint(
  bytes: Uint8Array,
  offset: number
): { length: number; value: number; raw: number[] } | undefined {
  const first = bytes[offset];
  if (first === undefined || first === 0) {
    return;
  }
  const length = Math.clz32(first) - 23;
  if (offset + length > bytes.length) {
    return;
  }
  const raw = [...bytes.subarray(offset, offset + length)];
  // The bits after the length marker: the low 8 - length bits.
  let value = first % 2 ** (8 - length);
  for (const byte of raw.slice(1)) {
    value = value * 256 + byte;
  }
  return { length, value, raw };
}

/** The EBML header, whose DocType element, read inside that header, is `webm`. */
function isWebmVideo(bytes: Uint8Array): boolean {
  if (!EBML_MAGIC.every((byte, index) => bytes[index] === byte)) {
    return false;
  }
  const headerSize = readVint(bytes, EBML_MAGIC.length);
  if (headerSize === undefined) {
    return false;
  }
  const start = EBML_MAGIC.length + headerSize.length;
  const end = Math.min(start + headerSize.value, bytes.length);
  let offset = start;
  while (offset < end) {
    const id = readVint(bytes, offset);
    const size = id && readVint(bytes, offset + id.length);
    if (id === undefined || size === undefined) {
      return false;
    }
    const dataStart = offset + id.length + size.length;
    const dataEnd = dataStart + size.value;
    if (dataEnd > end) {
      return false;
    }
    const isDocType =
      id.raw.length === EBML_DOC_TYPE_ID.length &&
      id.raw.every((byte, index) => byte === EBML_DOC_TYPE_ID[index]);
    if (isDocType) {
      return asciiAt(bytes, dataStart, dataEnd) === "webm";
    }
    offset = dataEnd;
  }
  return false;
}

function isWavAudio(bytes: Uint8Array): boolean {
  return asciiAt(bytes, 0, 4) === "RIFF" && asciiAt(bytes, 8, 12) === "WAVE";
}

/**
 * An ID3 tag, or an MPEG audio frame header for Layer III: the frame sync,
 * a version other than the reserved one, layer bits `01`, and a bitrate and
 * sample-rate index other than the reserved values. AAC's ADTS headers
 * (layer `00`) and a UTF-16 byte-order mark (`FF FE`, layer `11`) fail it.
 */
function isMp3Audio(bytes: Uint8Array): boolean {
  if (asciiAt(bytes, 0, 3) === "ID3") {
    return true;
  }
  const [sync, flags, rates] = bytes;
  if (sync !== 0xff || flags === undefined || rates === undefined) {
    return false;
  }
  // A byte's bit fields, read as arithmetic: AAABBCCD in `flags`, EEEEFFGH
  // in `rates`. A (frame sync) must be 111, B is the version, C the layer,
  // E the bitrate index and F the sample-rate index.
  const frameSync = flags >= 0xe0;
  const version = Math.floor(flags / 8) % 4;
  const layer = Math.floor(flags / 2) % 4;
  const bitrate = Math.floor(rates / 16);
  const sampleRate = Math.floor(rates / 4) % 4;
  return (
    frameSync &&
    version !== 1 &&
    layer === 1 &&
    bitrate !== 15 &&
    sampleRate !== 3
  );
}

/** `glTF` in bytes 0-3 and container version 2, little-endian, in bytes 4-7. */
function isGlb(bytes: Uint8Array): boolean {
  return (
    asciiAt(bytes, 0, 4) === "glTF" &&
    bytes.length >= 8 &&
    new DataView(bytes.buffer, bytes.byteOffset).getUint32(4, true) === 2
  );
}

const BINARY_FBX_MAGIC = "Kaydara FBX Binary  ";

/** The binary FBX header: its 20-character magic, then a NUL byte. */
function isBinaryFbx(bytes: Uint8Array): boolean {
  return (
    bytes.length > BINARY_FBX_MAGIC.length &&
    asciiAt(bytes, 0, BINARY_FBX_MAGIC.length) === BINARY_FBX_MAGIC &&
    bytes[BINARY_FBX_MAGIC.length] === 0
  );
}

/**
 * Names a stored file's type from its leading bytes, or `undefined` for
 * anything that is not one of the stored types. The bytes decide,
 * never a request's `Content-Type` or a provider's label: a type taken from a
 * label would let a file be served as something it is not.
 */
export function sniffMediaMime(bytes: Uint8Array): StoredMediaType | undefined {
  const image = sniffImageMime(bytes);
  if (image !== undefined) {
    return STORED_MEDIA_TYPES.find((type) => type === image);
  }
  const mp4 = sniffMp4Mime(bytes);
  if (mp4 !== undefined) {
    return mp4;
  }
  if (isWebmVideo(bytes)) {
    return "video/webm";
  }
  if (isWavAudio(bytes)) {
    return "audio/wav";
  }
  if (isMp3Audio(bytes)) {
    return "audio/mpeg";
  }
  if (isGlb(bytes)) {
    return "model/gltf-binary";
  }
  if (isBinaryFbx(bytes)) {
    return "application/vnd.autodesk.fbx";
  }
  return;
}
