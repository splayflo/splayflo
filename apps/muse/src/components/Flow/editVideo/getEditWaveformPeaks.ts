/** Peaks on a bounded output interval; signed shifts expose silence at its edges. */
export function getEditWaveformPeaks(
  buffer: AudioBuffer,
  samples: number,
  shift: number,
  bins = 100
): readonly number[] {
  const peaks = new Float32Array(bins);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const data = buffer.getChannelData(channel);
    for (let bin = 0; bin < bins; bin++) {
      const from = Math.max(0, Math.floor((bin * samples) / bins) - shift);
      const end = Math.min(
        buffer.length,
        Math.floor(((bin + 1) * samples) / bins) - shift
      );
      for (let sample = from; sample < end; sample++) {
        peaks[bin] = Math.max(peaks[bin], Math.abs(data[sample]));
      }
    }
  }
  return Array.from(peaks);
}
