import type * as decoding from "lib0/decoding";
import { readFrameBytes } from "./readFrameBytes";

const utf8 = new TextDecoder("utf-8", { fatal: true });

/** A length-prefixed UTF-8 string (`writeVarString`); bytes that are not UTF-8 throw. */
export function readFrameString(decoder: decoding.Decoder): string {
  return utf8.decode(readFrameBytes(decoder));
}
