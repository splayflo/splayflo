/** Copy a soundtrack excerpt at its original speed and channel layout. Pad short reads with silence. */
export function fitMotionSoundtrack(
  source: AudioBuffer,
  seconds: number,
  startsAt = 0
): AudioBuffer {
  const length = Math.round(seconds * source.sampleRate);
  const start = Math.round(startsAt * source.sampleRate);
  if (start === 0 && source.length === length) {
    return source;
  }
  const fitted = new AudioBuffer({
    sampleRate: source.sampleRate,
    numberOfChannels: source.numberOfChannels,
    length,
  });
  for (let channel = 0; channel < source.numberOfChannels; channel++) {
    fitted
      .getChannelData(channel)
      .set(source.getChannelData(channel).subarray(start, start + length));
  }
  return fitted;
}
