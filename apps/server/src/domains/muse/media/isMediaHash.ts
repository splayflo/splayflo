import { MEDIA_HASH_PATTERN } from "./constants";

const MEDIA_HASH = new RegExp(MEDIA_HASH_PATTERN);

/** A SHA-256 in the form the media store files it under: 64 lowercase hex. */
export function isMediaHash(value: string): boolean {
  return MEDIA_HASH.test(value);
}
