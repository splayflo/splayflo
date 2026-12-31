import { extractAudioPeaks } from "@/components/AudioPlayer/extractAudioPeaks";
import { ANALYSIS_FPS, BANDS } from "./constants";
import { measurePitchFalls } from "./measurePitchFalls";
import type { SpeedTrack } from "./types";

function normalize(values: number[]) {
  const sorted = [...values].sort((a, b) => a - b);
  const peak = Math.max(
    0.0001,
    sorted[Math.round((values.length - 1) * 0.97)] ?? 0
  );
  return values.map((value) => Math.min(1, value / peak));
}

async function analyzeBand(
  buffer: AudioBuffer,
  low: number,
  high: number,
  pitched: boolean
) {
  const context = new OfflineAudioContext(1, buffer.length, buffer.sampleRate);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const highpass = new BiquadFilterNode(context, {
    type: "highpass",
    frequency: low,
  });
  const lowpass = new BiquadFilterNode(context, {
    type: "lowpass",
    frequency: high,
  });
  source.connect(highpass).connect(lowpass).connect(context.destination);
  source.start();
  const filtered = (await context.startRendering()).getChannelData(0);
  const count = Math.max(1, Math.ceil(buffer.duration * ANALYSIS_FPS));
  const radius = Math.round(buffer.sampleRate * 0.0125);
  const energy = Array.from({ length: count }, (_, i) => {
    const center = Math.floor(((i + 0.5) * buffer.sampleRate) / ANALYSIS_FPS);
    const from = Math.max(0, center - radius);
    const to = Math.min(filtered.length, center + radius);
    let sum = 0;
    for (let sample = from; sample < to; sample++) {
      sum += filtered[sample] ** 2;
    }
    return Math.sqrt(sum / Math.max(1, to - from));
  });
  const changes = energy.map((value, index) => {
    const prior = energy[Math.max(0, index - 2)];
    return Math.log1p(16 * value) - Math.log1p(16 * prior);
  });
  return {
    level: normalize(energy),
    attack: normalize(changes.map((value) => Math.max(0, value))),
    release: normalize(changes.map((value) => Math.max(0, -value))),
    pitchFall: pitched
      ? measurePitchFalls(filtered, buffer.sampleRate, energy)
      : [],
  };
}

export async function analyzeSpeedTrack(
  src: string,
  signal: AbortSignal
): Promise<SpeedTrack> {
  const response = await fetch(src, { signal });
  if (!response.ok) {
    throw new Error("The audio file could not be opened.");
  }
  const context = new OfflineAudioContext(1, 1, 24_000);
  const buffer = await context.decodeAudioData(await response.arrayBuffer());
  signal.throwIfAborted();
  const [sub, low, mid, high] = await Promise.all(
    BANDS.map((band) =>
      analyzeBand(buffer, band.low, band.high, band.id === "sub")
    )
  );
  signal.throwIfAborted();
  return {
    duration: buffer.duration,
    peaks: extractAudioPeaks(
      Array.from({ length: buffer.numberOfChannels }, (_, i) =>
        buffer.getChannelData(i)
      ),
      Math.min(65_536, Math.ceil(buffer.duration * 120))
    ),
    signals: { sub, low, mid, high },
  };
}
