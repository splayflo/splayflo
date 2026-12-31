const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff];
const RIFF = [0x52, 0x49, 0x46, 0x46];
const WEBP = [0x57, 0x45, 0x42, 0x50];

/**
 * Names an input image's format from its leading bytes, or `undefined` for
 * anything that is not PNG, JPEG or WebP.
 *
 * The bytes, not the upload's label: Bun types a multipart file part by its
 * file name and ignores its Content-Type, and a browser names every Blob that
 * is not a File "blob", so a generated image arrives with no type at all.
 */
export function sniffImageMime(bytes: Uint8Array): string | undefined {
  const startsWith = (signature: readonly number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  if (startsWith(PNG)) {
    return "image/png";
  }
  if (startsWith(JPEG)) {
    return "image/jpeg";
  }
  if (startsWith(RIFF) && startsWith(WEBP, 8)) {
    return "image/webp";
  }
  return undefined;
}
