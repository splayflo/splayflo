import { pulseSound } from "../../animationPacks/packs/pulse/pulse.sound";
import type { SoundCue } from "../../animationPacks/types";

export type SocketSoundCue = SoundCue;

const CUES: readonly SocketSoundCue[] = ["connect", "reject", "complete"];
const STORAGE_KEY = "splayflo.socketSounds.enabled";

type StorageLike = {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
};

type CreateOptions = {
  storage?: StorageLike;
  renderCue?: (ctx: AudioContext, cue: SocketSoundCue) => void;
};

export type SocketSounds = {
  cues: readonly SocketSoundCue[];
  isEnabled: () => boolean;
  setEnabled: (on: boolean) => void;
  play: (cue: SocketSoundCue) => void;
};

function defaultStorage(): StorageLike | null {
  if (typeof window === "undefined") {
    return null;
  }

  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function createSocketSounds(options: CreateOptions = {}): SocketSounds {
  const storage = options.storage ?? defaultStorage();
  const renderCue = options.renderCue ?? pulseSound.renderCue;
  let enabled = storage?.getItem(STORAGE_KEY) === "true";
  let ctx: AudioContext | null = null;

  function ensureCtx(): AudioContext | null {
    if (typeof window === "undefined") {
      return null;
    }

    const AudioContextCtor = window.AudioContext;
    if (!AudioContextCtor) {
      return null;
    }

    ctx ??= new AudioContextCtor();
    if (ctx.state === "suspended") {
      ctx.resume().catch(() => undefined);
    }
    return ctx;
  }

  return {
    cues: CUES,
    isEnabled: () => enabled,
    setEnabled(on: boolean) {
      enabled = on;
      storage?.setItem(STORAGE_KEY, on ? "true" : "false");
      if (on) {
        ensureCtx();
      }
    },
    play(cue: SocketSoundCue) {
      if (!enabled) {
        return;
      }

      const audioContext = ensureCtx();
      if (!audioContext) {
        return;
      }

      try {
        renderCue(audioContext, cue);
      } catch {
        return;
      }
    },
  };
}
