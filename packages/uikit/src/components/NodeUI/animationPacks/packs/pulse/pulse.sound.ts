import type { SoundChannel, SoundCue } from "../../types";

type ToneOptions = {
  f0: number;
  f1?: number;
  type?: OscillatorType;
  dur?: number;
  gain?: number;
  attack?: number;
  t0?: number;
};

function tone(ctx: AudioContext, options: ToneOptions): void {
  const now = ctx.currentTime + (options.t0 ?? 0);
  const dur = options.dur ?? 0.12;
  const f1 = options.f1 ?? options.f0;
  const osc = ctx.createOscillator();
  osc.type = options.type ?? "sine";
  osc.frequency.setValueAtTime(options.f0, now);
  if (f1 !== options.f0) {
    osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(
    options.gain ?? 0.18,
    now + (options.attack ?? 0.004)
  );
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function noise(
  ctx: AudioContext,
  options: { dur?: number; gain?: number; filt?: number; q?: number }
): void {
  const now = ctx.currentTime;
  const dur = options.dur ?? 0.05;
  const frameCount = Math.floor(ctx.sampleRate * dur);
  const buffer = ctx.createBuffer(1, frameCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);

  for (let index = 0; index < frameCount; index += 1) {
    data[index] = (Math.random() * 2 - 1) * (1 - index / frameCount);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = options.filt ?? 1200;
  filter.Q.value = options.q ?? 0.8;

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(options.gain ?? 0.12, now);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(now);
  source.stop(now + dur + 0.01);
}

function renderCue(ctx: AudioContext, cue: SoundCue): void {
  if (cue === "connect") {
    noise(ctx, { dur: 0.045, gain: 0.14, filt: 2200, q: 0.6 });
    tone(ctx, {
      f0: 330,
      f1: 494,
      type: "triangle",
      dur: 0.1,
      gain: 0.1,
      t0: 0.005,
    });
    return;
  }

  if (cue === "reject") {
    noise(ctx, { dur: 0.08, gain: 0.16, filt: 320, q: 1.2 });
    tone(ctx, { f0: 150, f1: 120, type: "sine", dur: 0.12, gain: 0.1 });
    return;
  }

  tone(ctx, { f0: 523, type: "sine", dur: 0.12, gain: 0.09 });
  tone(ctx, { f0: 784, type: "sine", dur: 0.16, gain: 0.085, t0: 0.11 });
}

export const pulseSound: SoundChannel = { renderCue };
