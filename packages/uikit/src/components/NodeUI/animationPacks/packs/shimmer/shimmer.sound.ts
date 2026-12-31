import type { SoundChannel, SoundCue } from "../../types";

type ToneOptions = {
  f0: number;
  f1?: number;
  dur?: number;
  gain?: number;
  t0?: number;
};

function tone(ctx: AudioContext, options: ToneOptions): void {
  const now = ctx.currentTime + (options.t0 ?? 0);
  const dur = options.dur ?? 0.12;
  const f1 = options.f1 ?? options.f0;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(options.f0, now);
  if (f1 !== options.f0) {
    osc.frequency.exponentialRampToValueAtTime(f1, now + dur);
  }

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(options.gain ?? 0.05, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + dur + 0.02);
}

function renderCue(ctx: AudioContext, cue: SoundCue): void {
  if (cue === "connect") {
    tone(ctx, { f0: 440, f1: 523, dur: 0.09, gain: 0.05 });
    return;
  }

  if (cue === "reject") {
    tone(ctx, { f0: 140, f1: 110, dur: 0.14, gain: 0.06 });
    return;
  }

  tone(ctx, { f0: 660, dur: 0.18, gain: 0.05 });
}

export const shimmerSound: SoundChannel = { renderCue };
