/**
 * The bitrate a join encodes at: the highest of its inputs', as a whole
 * number because an encoder refuses a fractional one. Null when no input
 * reports a usable bitrate.
 */
export function joinBitrate(bitrates: readonly number[]): number | null {
  const usable = bitrates.filter(
    (bitrate) => Number.isFinite(bitrate) && bitrate >= 0.5
  );
  return usable.length === 0 ? null : Math.round(Math.max(...usable));
}
