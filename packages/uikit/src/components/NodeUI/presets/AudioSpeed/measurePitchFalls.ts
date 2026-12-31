import { ANALYSIS_FPS } from "./constants";

const PITCH_RATE = 2400;
const RADIUS = 60;
const WEIGHTS = Array.from(
  { length: 2 * RADIUS + 1 },
  (_, i) => 0.5 + 0.5 * Math.cos((Math.PI * (i - RADIUS)) / (RADIUS + 1))
);

function pitchAt(samples: Float32Array, center: number) {
  if (center < RADIUS + 41 || center + RADIUS + 41 >= samples.length) {
    return 0;
  }
  const values = new Float64Array(83);
  let best = 0;
  for (let lag = 18; lag < values.length; lag++) {
    const start = center - Math.floor(lag / 2) - RADIUS;
    let correlation = 0;
    let first = 0;
    let second = 0;
    for (let i = 0; i < WEIGHTS.length; i++) {
      const a = samples[start + i];
      const b = samples[start + i + lag];
      const weight = WEIGHTS[i];
      correlation += a * b * weight;
      first += a * a * weight;
      second += b * b * weight;
    }
    const score = correlation / Math.max(1e-9, Math.sqrt(first * second));
    values[lag] = score;
    best = Math.max(best, score);
  }
  for (let i = 19; i + 1 < values.length; i++) {
    const [a, b, c] = [values[i - 1], values[i], values[i + 1]];
    if (b >= a && b > c && b >= Math.max(0.73, best * 0.89)) {
      return PITCH_RATE / (i + (0.5 * (a - c)) / (a - 2 * b + c));
    }
  }
  return 0;
}

export function measurePitchFalls(
  filtered: Float32Array,
  sampleRate: number,
  energy: number[]
): number[] {
  const skip = sampleRate / PITCH_RATE;
  const samples = Float32Array.from(
    { length: Math.floor(filtered.length / skip) },
    (_, i) => filtered[Math.floor(i * skip)]
  );
  const sorted = [...energy].sort((a, b) => a - b);
  const gate = Math.max(
    0.004,
    (sorted[Math.floor(sorted.length * 0.6)] ?? 0) * 0.65
  );
  const pitch = energy.map((level, i) =>
    level >= gate * 0.3
      ? pitchAt(samples, Math.floor(((i + 0.5) * PITCH_RATE) / ANALYSIS_FPS))
      : 0
  );
  return pitch.map((middle, i) => {
    const before = pitch[i - 2];
    const after = pitch[i + 2];
    if (!(before > 0 && middle > 0 && after > 0 && energy[i] >= gate)) {
      return 0;
    }
    const rise = 12 * Math.log2(before / middle);
    const fall = 12 * Math.log2(middle / after);
    return rise >= 0.18 && fall >= 0.18 && rise + fall <= 12
      ? Math.min(1, (rise + fall) / 5)
      : 0;
  });
}
