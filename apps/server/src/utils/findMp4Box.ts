/** Finds the payload of a box only if all sibling box headers fit in their container. */
export function findMp4Box(
  bytes: Uint8Array,
  type: string,
  accept?: (payload: Uint8Array) => boolean
): Uint8Array | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  let result: Uint8Array | undefined;
  while (offset < bytes.length) {
    if (offset + 8 > bytes.length) {
      return undefined;
    }
    let size = view.getUint32(offset);
    let header = 8;
    if (size === 1) {
      if (offset + 16 > bytes.length) {
        return undefined;
      }
      const large = view.getBigUint64(offset + 8);
      if (large > BigInt(bytes.length - offset)) {
        return undefined;
      }
      size = Number(large);
      header = 16;
    } else if (size === 0) {
      size = bytes.length - offset;
    }
    if (size < header || offset + size > bytes.length) {
      return undefined;
    }
    if (
      String.fromCharCode(...bytes.subarray(offset + 4, offset + 8)) === type
    ) {
      const payload = bytes.subarray(offset + header, offset + size);
      if (!accept || (!result && accept(payload))) {
        result = payload;
      }
    }
    offset += size;
  }
  return result;
}
