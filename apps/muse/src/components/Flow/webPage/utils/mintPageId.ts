/**
 * A new page id: 16 random bytes as base64url without padding, 22
 * characters. Made on the device, written to the node before the first
 * request leaves, and kept for every later publish.
 */
export function mintPageId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
}
