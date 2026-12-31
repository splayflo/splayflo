import { SAND_RESONANCES } from "./sandResonances";

export const MOTION_AUDIO_SAMPLE_RATE = 48_000;
export const MOTION_AUDIO_MAX_SECONDS = 30;
const ENVELOPE_HZ = 100;
const WAVEFORM_HZ = 60;

type Band = { quick: Float32Array; slow: Float32Array };
export type MotionAudioFeatures = {
  duration: number;
  peaks: readonly number[];
  /** Band-pass envelopes at the calibrated sand-plate pitches. */
  pitched?: readonly Band[];
  low: Band;
  high: Band;
  framesPerSecond: number;
};

type AudioSamples = Pick<
  AudioBuffer,
  "sampleRate" | "numberOfChannels" | "length" | "getChannelData"
>;

/** Two-pole Butterworth filters have isolated state for each source channel. */
function bandFilter(
  type: "low" | "high" | "pitch",
  hz: number,
  sampleRate: number
) {
  const angle = (2 * Math.PI * hz) / sampleRate;
  const cosine = Math.cos(angle);
  const alpha = Math.sin(angle) / (type === "pitch" ? 16 : Math.SQRT2);
  const a0 = 1 + alpha;
  const b0 =
    type === "pitch"
      ? alpha / a0
      : (type === "low" ? 1 - cosine : 1 + cosine) / (2 * a0);
  const b1 = type === "pitch" ? 0 : (type === "low" ? 2 : -2) * b0;
  const b2 = type === "pitch" ? -b0 : b0;
  const a1 = (-2 * cosine) / a0;
  const a2 = (1 - alpha) / a0;
  let z1 = 0,
    z2 = 0;
  return (input: number) => {
    const output = b0 * input + z1;
    z1 = b1 * input - a1 * output + z2;
    z2 = b2 * input - a2 * output;
    return output;
  };
}

function envelopes(
  energy: Float64Array,
  counts: Uint32Array,
  rate: number
): Band {
  // Index zero is the instant before the first sample. Both responses use
  // the same absolute RMS scale so a quiet, absent band stays quiet.
  const quick = new Float32Array(energy.length + 1);
  const slow = new Float32Array(energy.length + 1);
  const approach = (ms: number) => 1 - Math.exp(-1000 / (rate * ms));
  const qa = approach(15),
    qr = approach(95);
  const sa = approach(140),
    sr = approach(360);
  for (let bin = 0; bin < energy.length; bin++) {
    const rms = Math.sqrt(energy[bin] / Math.max(1, counts[bin]));
    const level = Math.max(0, Math.min(1, (rms - 0.002) / 0.48));
    quick[bin + 1] =
      quick[bin] + (level - quick[bin]) * (level > quick[bin] ? qa : qr);
    slow[bin + 1] =
      slow[bin] + (level - slow[bin]) * (level > slow[bin] ? sa : sr);
  }
  return { quick, slow };
}

export function analyzeMotionAudio(buffer: AudioSamples): MotionAudioFeatures {
  const length = Math.min(
    buffer.length,
    buffer.sampleRate * MOTION_AUDIO_MAX_SECONDS
  );
  const duration = length / buffer.sampleRate;
  const hop = Math.max(1, Math.round(buffer.sampleRate / ENVELOPE_HZ));
  const bins = Math.ceil(length / hop);
  const lowEnergy = new Float64Array(bins);
  const highEnergy = new Float64Array(bins);
  const pitchEnergy = SAND_RESONANCES.map(() => new Float64Array(bins));
  const counts = new Uint32Array(bins);
  const peaks = new Float32Array(Math.ceil(duration * WAVEFORM_HZ));

  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const samples = buffer.getChannelData(channel);
    const low = bandFilter("low", 180, buffer.sampleRate);
    const pitchFilters = SAND_RESONANCES.map(({ hz }) =>
      bandFilter("pitch", hz, buffer.sampleRate)
    );
    const high = bandFilter("high", 2600, buffer.sampleRate);
    for (let i = 0; i < length; i++) {
      const sample = samples[i];
      const bass = low(sample);
      const treble = high(sample);
      const bin = Math.floor(i / hop);
      lowEnergy[bin] += bass * bass;
      highEnergy[bin] += treble * treble;
      for (let p = 0; p < pitchFilters.length; p++) {
        const component = pitchFilters[p](sample);
        pitchEnergy[p][bin] += component * component;
      }
      counts[bin]++;
      const peakBin = Math.floor((i * peaks.length) / length);
      peaks[peakBin] = Math.max(peaks[peakBin], Math.min(1, Math.abs(sample)));
    }
  }
  const framesPerSecond = buffer.sampleRate / hop;
  return {
    duration,
    framesPerSecond,
    peaks: Array.from(peaks),
    pitched: pitchEnergy.map((energy) =>
      envelopes(energy, counts, framesPerSecond)
    ),
    low: envelopes(lowEnergy, counts, framesPerSecond),
    high: envelopes(highEnergy, counts, framesPerSecond),
  };
}
