/** A light color as `#RRGGBB`; channels outside 0–1 are held to the ends. */
export function lightColorToHex(color: readonly number[]): string {
  const channel = (value: number | undefined) =>
    Math.round(Math.min(1, Math.max(0, value ?? 0)) * 255)
      .toString(16)
      .padStart(2, "0");
  return `#${channel(color[0])}${channel(color[1])}${channel(color[2])}`.toUpperCase();
}
