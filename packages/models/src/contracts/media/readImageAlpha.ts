/** Read encoded alpha declarations. Pixel decoding is separately required by inspection. */
export function readImageAlpha(bytes: Uint8Array, mime: string): boolean {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (
    mime === "image/jpeg" &&
    bytes.length >= 4 &&
    bytes[0] === 255 &&
    bytes[1] === 216 &&
    bytes.at(-2) === 255 &&
    bytes.at(-1) === 217
  ) {
    return false;
  }
  if (
    mime === "image/png" &&
    bytes.length >= 33 &&
    view.getUint32(0) === 0x89_50_4e_47 &&
    view.getUint32(4) === 0x0d_0a_1a_0a
  ) {
    let alpha = false;
    let header = false;
    for (let offset = 8; offset + 12 <= bytes.length; ) {
      const length = view.getUint32(offset);
      const type = String.fromCharCode(
        ...bytes.subarray(offset + 4, offset + 8)
      );
      if (offset + length + 12 > bytes.length) {
        throw new Error("Truncated PNG chunk");
      }
      if (type === "IHDR") {
        if (header || offset !== 8 || length !== 13) {
          throw new Error("Invalid PNG header");
        }
        header = true;
        const color = bytes[offset + 17];
        if (![0, 2, 3, 4, 6].includes(color ?? -1)) {
          throw new Error("Unknown PNG color type");
        }
        alpha = color === 4 || color === 6;
      }
      if (type === "tRNS") {
        alpha = true;
      }
      if (type === "IEND" && header && length === 0) {
        return alpha;
      }
      offset += length + 12;
    }
  }
  if (
    mime === "image/webp" &&
    bytes.length >= 20 &&
    view.getUint32(0) === 0x52_49_46_46 &&
    view.getUint32(8) === 0x57_45_42_50 &&
    view.getUint32(4, true) + 8 === bytes.length
  ) {
    let alpha = false;
    let pixels = false;
    for (let offset = 12; offset + 8 <= bytes.length; ) {
      const type = String.fromCharCode(...bytes.subarray(offset, offset + 4));
      const length = view.getUint32(offset + 4, true);
      if (offset + 8 + length > bytes.length) {
        throw new Error("Truncated WebP chunk");
      }
      if (type === "ALPH") {
        alpha = true;
      }
      if (type === "VP8X" && length >= 10) {
        alpha ||= Math.floor((bytes[offset + 8] ?? 0) / 16) % 2 !== 0;
      }
      if (type === "VP8L" && length >= 5 && bytes[offset + 8] === 47) {
        pixels = true;
        alpha ||=
          Math.floor(view.getUint32(offset + 9, true) / 2 ** 28) % 2 !== 0;
      }
      if (type === "VP8 ") {
        pixels = true;
      }
      offset += 8 + length + (length % 2);
    }
    if (pixels) {
      return alpha;
    }
  }
  throw new Error("Image alpha could not be established");
}
