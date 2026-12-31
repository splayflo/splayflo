/** Maximum absolute sample in each time bin, across all channels. */
export function extractAudioPeaks(
  channels: readonly Float32Array[],
  bins = 96
): number[] {
  const length = channels.reduce(
    (max, channel) => Math.max(max, channel.length),
    0
  );
  if (length === 0 || bins < 1 || !Number.isSafeInteger(bins)) {
    return [];
  }
  const count = Math.min(bins, length);
  return Array.from({ length: count }, (_, bin) => {
    let peak = 0;
    const start = Math.floor((bin * length) / count);
    const end = Math.floor(((bin + 1) * length) / count);
    for (const channel of channels) {
      for (let i = start; i < end; i++) {
        const sample = channel[i];
        if (sample !== undefined && Number.isFinite(sample)) {
          peak = Math.max(peak, Math.abs(sample));
        }
      }
    }
    return Math.min(1, peak);
  });
}
