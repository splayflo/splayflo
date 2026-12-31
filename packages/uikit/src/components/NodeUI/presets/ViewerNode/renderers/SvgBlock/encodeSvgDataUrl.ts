/**
 * Base64 data URL for SVG source. Encodes UTF-8 bytes before `btoa`, which
 * throws on any character above U+00FF.
 */
export function encodeSvgDataUrl(source: string): string {
  const bytes = new TextEncoder().encode(source);
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return `data:image/svg+xml;base64,${btoa(binary)}`;
}
