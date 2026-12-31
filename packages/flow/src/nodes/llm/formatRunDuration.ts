/** `<0.1 s`, `18.4 s`, or `1m 12s`. Tenths below one minute. */
export function formatRunDuration(ms: number): string {
  const tenths = Math.round(ms / 100);
  if (tenths === 0) {
    return "<0.1 s";
  }
  if (tenths < 600) {
    return `${(tenths / 10).toFixed(1)} s`;
  }
  const seconds = Math.round(ms / 1000);
  return `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
