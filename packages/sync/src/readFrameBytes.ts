import * as decoding from "lib0/decoding";

/**
 * A length-prefixed byte run (`writeVarUint8Array`), refused when it runs
 * past the end. lib0's own reader trusts the length: over a view into a
 * larger buffer it would read whatever bytes follow.
 */
export function readFrameBytes(decoder: decoding.Decoder): Uint8Array {
  const length = decoding.readVarUint(decoder);
  const end = decoder.pos + length;
  if (end > decoder.arr.length) {
    throw new Error("frame: a byte run ends past the end of the body");
  }
  const bytes = decoder.arr.subarray(decoder.pos, end);
  decoder.pos = end;
  return bytes;
}
