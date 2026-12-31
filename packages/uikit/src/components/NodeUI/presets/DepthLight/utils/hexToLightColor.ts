/** `#rrggbb` to a light color: three channels, 0–1, in the same space as the presets. */
export function hexToLightColor(hex: string): [number, number, number] {
  const match = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!match) {
    throw new Error(`Not a #rrggbb color: ${hex}`);
  }
  const channel = (pair: string | undefined) =>
    Number.parseInt(pair ?? "0", 16) / 255;
  return [channel(match[1]), channel(match[2]), channel(match[3])];
}
