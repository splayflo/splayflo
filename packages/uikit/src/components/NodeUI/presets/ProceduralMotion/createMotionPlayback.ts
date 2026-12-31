import { fitMotionSoundtrack } from "./fitMotionSoundtrack";

type Sound = { context: AudioContext; buffer: AudioBuffer };

export function createMotionPlayback(
  offset: number,
  duration: number,
  repeat: boolean,
  muted: boolean,
  sound?: Sound
) {
  const clock = sound
    ? () => sound.context.currentTime
    : () => performance.now() / 1000;
  const source = sound?.context.createBufferSource();
  const gain = sound?.context.createGain();
  const stop = () => {
    if (source) {
      // Disconnect also covers a source that never started (silent tail).
      source.disconnect();
      if (source.buffer) {
        source.stop();
      }
    }
    gain?.disconnect();
  };
  if (sound && source && gain && (repeat || offset < sound.buffer.duration)) {
    const { context, buffer } = sound;
    // Pad only when a native repeat needs a silent tail. The exporter shares this PCM fit.
    source.buffer =
      repeat && buffer.duration < duration
        ? fitMotionSoundtrack(buffer, duration)
        : buffer;
    source.loop = repeat;
    source.loopEnd = duration;
    gain.gain.value = muted ? 0 : 1;
    source.connect(gain);
    gain.connect(context.destination);
  }
  // Start both clocks after copying any padded PCM, even on a slow device.
  const started = clock();
  const elapsed = () => offset + Math.max(0, clock() - started);
  if (source?.buffer && gain) {
    try {
      source.start(started, offset);
      if (!repeat) {
        source.stop(started + duration - offset);
      }
    } catch (error) {
      source.disconnect();
      gain.disconnect();
      throw error;
    }
  }
  return {
    time: () => (repeat ? elapsed() % duration : Math.min(duration, elapsed())),
    setMuted: (next: boolean) => {
      if (gain) {
        gain.gain.value = next ? 0 : 1;
      }
    },
    stop,
  };
}
