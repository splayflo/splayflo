import { ANALYSIS_FPS } from "./constants";
import type { AudioSpeedSettings, SpeedPoint, SpeedTrack } from "./types";

function limitPullbacks(rates: number[], step: number, cap: number) {
  for (let i = 0; i < rates.length; ) {
    if (rates[i] >= 0) {
      i++;
      continue;
    }
    const start = i;
    let distance = 0;
    while (i < rates.length && rates[i] < 0) {
      distance -= step * rates[i];
      i++;
    }
    const scale = Math.min(1, cap / distance);
    for (let j = start; j < i; j++) {
      rates[j] *= scale;
    }
  }
}

export function buildAudioSpeedCurve(
  track: SpeedTrack,
  settings: AudioSpeedSettings,
  videoDuration: number
): SpeedPoint[] {
  const selectionLength = settings.range.end - settings.range.start;
  if (selectionLength <= 0 || videoDuration <= 0) {
    return [];
  }
  const intervals = Math.max(1, Math.ceil(selectionLength * ANALYSIS_FPS));
  const step = selectionLength / intervals;
  const base = videoDuration / selectionLength;
  const mix = Array.from({ length: intervals }, (_, i) => {
    const time = settings.range.start + (i + 0.5) * step;
    const bin = Math.floor(time * ANALYSIS_FPS);
    let forward = 0;
    let backward = 0;
    for (const band of settings.bands) {
      const signal = track.signals[band.id][band.detector][bin] ?? 0;
      const normalized = Math.max(0, Math.min(10, band.strength)) / 10;
      if (band.direction === "push") {
        forward += 2.4 * signal * normalized;
      } else {
        backward -= 3.8 * signal * normalized;
      }
    }
    return { forward, backward, sum: forward + backward };
  });
  const average = mix.reduce((sum, point) => sum + point.sum, 0) / intervals;
  const rates = mix.map(({ sum }, i) => {
    const edge = Math.min(1, i / 9, (intervals - 1 - i) / 9);
    const speed = base + (sum - average) * edge * edge * (3 - 2 * edge);
    return speed < 0 ? 0.85 * Math.tanh(speed / 0.85) : speed;
  });
  limitPullbacks(rates, step, Math.max(0, settings.reverseLimitMs) / 1000);
  const forward = rates.reduce((sum, rate) => sum + Math.max(rate, 0), 0);
  const backward = rates.reduce((sum, rate) => sum - Math.min(rate, 0), 0);
  const scale = (videoDuration / step + backward) / forward;

  let position = 0;
  return mix.map((point, i) => {
    const previous = Math.max(0, Math.min(videoDuration, position));
    position += (rates[i] > 0 ? rates[i] * scale : rates[i]) * step;
    const next =
      i === intervals - 1
        ? videoDuration
        : Math.max(0, Math.min(videoDuration, position));
    return { ...point, position: previous, rate: (next - previous) / step };
  });
}
