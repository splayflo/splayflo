import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useMotionReduced } from "@/motion";
import { createMotionPlayback } from "./createMotionPlayback";
import {
  importMotionAudio,
  loadMotionSource,
  type MotionAudioAccess,
  prepareMotionExcerpt,
  sampleMotionAudio,
} from "./motionAudio";
import type { ProceduralMotionScene } from "./ProceduralMotion.types";

type Soundtrack = ProceduralMotionScene["soundtrack"];
type MotionTransportOptions = {
  duration: number;
  soundtrack?: Soundtrack;
  audioAccess?: MotionAudioAccess;
  ready: boolean;
  onSoundtrackChange: (next: Soundtrack) => void;
};
type Loaded = {
  id: string;
  access: MotionAudioAccess;
  source?: AudioBuffer;
  error?: string;
};
function message(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function useMotionTransport({
  duration,
  soundtrack,
  audioAccess,
  ready,
  onSoundtrackChange,
}: MotionTransportOptions) {
  const reduced = useMotionReduced();
  const id = soundtrack?.assetId;
  const name = soundtrack?.name;
  const [loaded, setLoaded] = useState<Loaded>();
  const [importing, setImporting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [repeat, setRepeatState] = useState(false);
  const [muted, setMutedState] = useState(false);
  const request = useRef(0);
  const playRequest = useRef(0);
  const pendingPlay = useRef(false);
  const context = useRef<AudioContext | null>(null);
  const session = useRef<ReturnType<typeof createMotionPlayback> | null>(null);
  const frame = useRef<number | undefined>(undefined);
  const position = useRef(0);
  const monitorMuted = useRef(false);
  const applySoundtrack = useRef(onSoundtrackChange);
  useLayoutEffect(() => {
    applySoundtrack.current = onSoundtrackChange;
  }, [onSoundtrackChange]);

  const currentLoad =
    loaded?.id === id && loaded?.access === audioAccess ? loaded : undefined;
  const source = currentLoad?.source;
  const sourceStart = Math.max(
    0,
    Math.min(soundtrack?.sourceStart ?? 0, (source?.duration ?? 0) - duration)
  );
  const audio = useMemo(
    () =>
      source ? prepareMotionExcerpt(source, duration, sourceStart) : undefined,
    [source, duration, sourceStart]
  );
  const loading = importing || Boolean(id && audioAccess && !currentLoad);
  const error =
    actionError ??
    currentLoad?.error ??
    (id && !audioAccess ? "Soundtrack access is unavailable." : null);
  const canPlay =
    ready && !reduced && duration > 0 && !loading && (!id || Boolean(audio));

  const cancelPlayback = useCallback(() => {
    ++playRequest.current;
    pendingPlay.current = false;
    if (frame.current !== undefined) {
      cancelAnimationFrame(frame.current);
    }
    frame.current = undefined;
    if (session.current) {
      position.current = session.current.time();
      session.current.stop();
      session.current = null;
    }
  }, []);
  const pause = useCallback(() => {
    cancelPlayback();
    setTime(position.current);
    setPlaying(false);
  }, [cancelPlayback]);
  const seek = useCallback(
    (seconds: number) => {
      if (!Number.isFinite(seconds)) {
        return;
      }
      cancelPlayback();
      position.current = Math.max(0, Math.min(duration, seconds));
      setPlaying(false);
      setTime(position.current);
    },
    [cancelPlayback, duration]
  );

  useLayoutEffect(() => {
    pause();
    setImporting(false);
    setActionError(null);
    // Undo, replacement, a different asset store, and unmount all invalidate a pending import.
    return () => {
      ++request.current;
    };
  }, [id, name, audioAccess, pause]);
  useEffect(() => {
    if (!(id && audioAccess)) {
      setLoaded(undefined);
      return;
    }
    let active = true;
    setLoaded(undefined);
    loadMotionSource(id, audioAccess).then(
      (source) => {
        if (active) {
          setLoaded({ id, access: audioAccess, source });
        }
      },
      (cause: unknown) => {
        if (active) {
          setLoaded({
            id,
            access: audioAccess,
            error: message(cause, "Could not load the soundtrack."),
          });
        }
      }
    );
    return () => {
      active = false;
    };
  }, [id, audioAccess]);
  useLayoutEffect(() => {
    cancelPlayback();
    position.current = Math.min(duration, position.current);
    setTime(position.current);
    setPlaying(false);
  }, [duration, sourceStart, cancelPlayback]);
  useLayoutEffect(() => {
    if (!canPlay) {
      pause();
    }
  }, [canPlay, pause]);
  useLayoutEffect(
    () => () => {
      cancelPlayback();
      const device = context.current;
      context.current = null;
      if (device && device.state !== "closed") {
        device.close().catch(() => undefined);
      }
    },
    [cancelPlayback]
  );

  const start = async (loop: boolean) => {
    if (!canPlay) {
      return;
    }
    cancelPlayback();
    const token = playRequest.current;
    const offset = position.current < duration ? position.current : 0;
    pendingPlay.current = true;
    setActionError(null);
    setPlaying(true);
    try {
      let sound: { context: AudioContext; buffer: AudioBuffer } | undefined;
      if (audio) {
        const device = context.current ?? new AudioContext();
        context.current = device;
        if (device.state !== "running") {
          await device.resume();
        }
        if (token !== playRequest.current) {
          return;
        }
        sound = { context: device, buffer: audio.buffer };
      }
      const playback = createMotionPlayback(
        offset,
        duration,
        loop,
        monitorMuted.current,
        sound
      );
      session.current = playback;
      pendingPlay.current = false;
      position.current = offset;
      setTime(offset);
      const tick = () => {
        if (playRequest.current !== token) {
          return;
        }
        position.current = playback.time();
        setTime(position.current);
        if (!loop && position.current >= duration) {
          pause();
        } else {
          frame.current = requestAnimationFrame(tick);
        }
      };
      frame.current = requestAnimationFrame(tick);
    } catch (cause) {
      if (token !== playRequest.current) {
        return;
      }
      pause();
      setActionError(message(cause, "Could not start audio playback."));
    }
  };
  const togglePlay = () => {
    if (session.current || pendingPlay.current) {
      pause();
    } else {
      start(repeat);
    }
  };
  const setRepeat = (next: boolean) => {
    setRepeatState(next);
    if (session.current || pendingPlay.current) {
      start(next);
    }
  };
  const setMuted = (next: boolean) => {
    monitorMuted.current = next;
    setMutedState(next);
    session.current?.setMuted(next);
  };
  const chooseFile = async (file: File) => {
    if (!audioAccess) {
      return;
    }
    pause();
    const token = ++request.current;
    setActionError(null);
    setImporting(true);
    try {
      const imported = await importMotionAudio(file, audioAccess);
      if (token === request.current) {
        applySoundtrack.current(imported);
      }
    } catch (cause) {
      if (token === request.current) {
        setActionError(message(cause, "Could not import this audio file."));
      }
    } finally {
      if (token === request.current) {
        setImporting(false);
      }
    }
  };
  const removeSoundtrack = () => {
    ++request.current;
    pause();
    setImporting(false);
    setActionError(null);
    if (id) {
      applySoundtrack.current(undefined);
    }
  };
  return {
    time,
    playing,
    canPlay,
    pause,
    seek,
    togglePlay,
    repeat,
    setRepeat,
    muted,
    setMuted,
    audio,
    source,
    sourceStart,
    setSourceStart: (next: number) => {
      if (!(source && soundtrack && Number.isFinite(next))) {
        return;
      }
      const start = Math.max(0, Math.min(next, source.duration - duration));
      if (sourceStart !== start) {
        pause();
        applySoundtrack.current({
          assetId: soundtrack.assetId,
          name: soundtrack.name,
          ...(start > 0 && { sourceStart: start }),
        });
      }
    },
    loading,
    importing,
    error,
    chooseFile,
    removeSoundtrack,
    canImport: Boolean(audioAccess),
    low: sampleMotionAudio(audio?.features, time, "low", "quick"),
    high: sampleMotionAudio(audio?.features, time, "high", "quick"),
  };
}
export type MotionTransport = ReturnType<typeof useMotionTransport>;
