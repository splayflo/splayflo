/**
 * Deterministic FNV-1a 32-bit hash over UTF-16 code units, returned as an
 * eight-character hex string. Used to derive a stable revision key for
 * text without its own version ID.
 */
export function fingerprintText(value: string): string {
  let hash = 0x81_1c_9d_c5;
  for (let index = 0; index < value.length; index += 1) {
    // biome-ignore lint/suspicious/noBitwiseOperators: FNV-1a requires XOR mixing.
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01_00_01_93);
  }
  // biome-ignore lint/suspicious/noBitwiseOperators: coerce to an unsigned 32-bit value before hex-encoding.
  return (hash >>> 0).toString(16).padStart(8, "0");
}
