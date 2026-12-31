/**
 * The playhead after `deltaMs` of playback, in seconds: it runs on and wraps
 * at the end of the timeline. One left beyond a timeline that got shorter
 * starts again from its end.
 */
export function advancePlayhead(
  current: number,
  deltaMs: number,
  length: number
): number {
  if (length <= 0) {
    return 0;
  }
  const next = Math.min(current, length) + deltaMs / 1000;
  return next >= length ? next % length : next;
}
