/** A frame rate for people: two decimals at most, none when whole. */
export function formatFps(fps: number): string {
  return String(Math.round(fps * 100) / 100);
}
