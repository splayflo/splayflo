/** A SHA-256 as an asset id spells it: 64 lowercase hex digits, nothing else. */
export function isMediaHash(value: string): boolean {
  return /^[0-9a-f]{64}$/.test(value);
}
