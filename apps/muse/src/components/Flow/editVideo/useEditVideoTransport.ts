import type { VideoSample } from "mediabunny";
import * as React from "react";
import { compositeEditSamples } from "./compositeEditSamples";
import { PREVIEW_MODE } from "./constants";
import type { VideoPlan } from "./resolveVideoTracks";
import type { EditVideoSources } from "./types";

type Transport = {
  mode: keyof typeof PREVIEW_MODE;
  start: number;
};

/** One video/audio clock survives picture drafts; prior sources stop before replacement. */
export function useEditVideoTransport({
  sources,
  plan,
  onPlaybackFrame,
  mix: suppliedMix,
  enabled,
}: {
  sources: EditVideoSources;
  plan: VideoPlan;
  /** A large multitrack timeline only needs its playhead and clock to tick. */
  onPlaybackFrame: (frame: number) => void;
  mix: (() => AudioBuffer | null) | null;
  enabled: boolean;
}) {
  const [request, setRequest] = React.useState<Transport>({
    mode: PREVIEW_MODE.still,
    start: 0,
  });
  const [error, setError] = React.useState("");
  const canvas = React.useRef<HTMLCanvasElement>(null);
  // Release the previous decoder before opening one for a new trim or seek.
  const pendingDraw = React.useRef(Promise.resolve());
  const [stills] = React.useState(() => new Map<string, VideoSample>());
  React.useEffect(
    () => () => {
      for (const sample of stills.values()) {
        sample.close();
      }
      stills.clear();
    },
    [sources, request.mode, stills]
  );

  const shownFrame = React.useRef(0);
  const previousRequest = React.useRef(request);
  const { length } = plan;
  const last = Math.max(0, length - 1);
  const audioClock = React.useRef<AudioContext | null>(null);
  const [soundEnabled, setSoundEnabled] = React.useState(false);
  // A paused edit needs a single picture, even when the user has enabled
  // sound. Build the mix on first playback and reuse it across seeks.
  const readMix = React.useMemo(() => {
    if (!(soundEnabled && suppliedMix)) {
      return null;
    }
    let cached: AudioBuffer | null | undefined;
    return () => {
      if (cached === undefined) {
        cached = suppliedMix();
      }
      return cached;
    };
  }, [suppliedMix, soundEnabled]);
  const playbackMix = request.mode === PREVIEW_MODE.still ? null : readMix;
  const disableSound = React.useCallback(() => {
    setSoundEnabled(false);
    const context = audioClock.current;
    audioClock.current = null;
    context?.close().catch(() => undefined);
  }, []);
  const enableSound = () => {
    if (!suppliedMix) {
      return;
    }
    try {
      const context = audioClock.current ?? new AudioContext();
      audioClock.current = context;
      setSoundEnabled(true);
      context.resume().catch(() => {
        if (audioClock.current === context) {
          disableSound();
          setError("Audio playback could not start");
        }
      });
    } catch {
      disableSound();
      setError("This browser cannot play audio");
    }
  };
  React.useEffect(
    () => () => {
      if (audioClock.current) {
        audioClock.current.close().catch(() => undefined);
        audioClock.current = null;
      }
    },
    []
  );

  React.useEffect(() => {
    const hidden = () => {
      if (document.visibilityState !== "hidden") {
        return;
      }
      setRequest({ mode: PREVIEW_MODE.still, start: shownFrame.current });
      disableSound();
    };
    document.addEventListener("visibilitychange", hidden);
    return () => document.removeEventListener("visibilitychange", hidden);
  }, [disableSound]);
  React.useEffect(() => {
    if (!enabled) {
      setRequest((current) =>
        current.mode === PREVIEW_MODE.still
          ? current
          : { mode: PREVIEW_MODE.still, start: shownFrame.current }
      );
    }
  }, [enabled]);

  React.useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let timer: number | undefined;
    let sound: AudioBufferSourceNode | undefined;
    let mix: AudioBuffer | null = null;
    let wake: (() => void) | undefined;
    const context = audioClock.current;
    const now = () =>
      context && mix && request.mode !== PREVIEW_MODE.still
        ? context.currentTime * 1000
        : performance.now();
    const waitUntil = async (due: number) => {
      const delay = due - now();
      if (delay > 0 && !signal.aborted) {
        await new Promise<void>((resolve) => {
          wake = resolve;
          timer = window.setTimeout(resolve, delay);
        });
      }
    };
    const draw = async () => {
      if (request.mode !== PREVIEW_MODE.still && !enabled) {
        return;
      }
      const ctx = canvas.current?.getContext("2d");
      if (!ctx) {
        return;
      }
      if (!length) {
        ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        return;
      }
      mix = playbackMix?.() ?? null;
      const looping = request.mode === PREVIEW_MODE.loop;
      let start = Math.min(
        last,
        request.mode !== PREVIEW_MODE.still &&
          previousRequest.current === request
          ? shownFrame.current
          : request.start
      );
      previousRequest.current = request;
      let epoch: number | undefined;
      let played = 0;
      do {
        let output = start;
        const limit = request.mode === PREVIEW_MODE.still ? start + 1 : length;
        const samples = compositeEditSamples(
          plan,
          sources.tracks,
          ctx.canvas,
          signal,
          start,
          limit,
          { stills: request.mode === PREVIEW_MODE.still ? stills : undefined }
        );
        for await (const sample of samples) {
          try {
            if (epoch === undefined) {
              if (context && mix && request.mode !== PREVIEW_MODE.still) {
                await context.resume();
                if (signal.aborted) {
                  return;
                }
                sound = context.createBufferSource();
                sound.buffer = mix;
                sound.connect(context.destination);
                sound.loop = looping;
                sound.loopStart = 0;
                sound.loopEnd = length / sources.fps;
                sound.start(context.currentTime, start / sources.fps);
              }
              epoch = now();
            }
            await waitUntil(epoch + (played * 1000) / sources.fps);
            if (signal.aborted) {
              return;
            }
            // Avoid queuing stale paints when a decoder misses the clock.
            if (
              output === start ||
              output === last ||
              now() < epoch + ((played + 1) * 1000) / sources.fps
            ) {
              sample.draw(ctx, 0, 0, ctx.canvas.width, ctx.canvas.height);
              shownFrame.current = output;
              if (request.mode !== PREVIEW_MODE.still) {
                onPlaybackFrame(output);
              }
            }
            output++;
            played++;
          } finally {
            sample.close();
          }
        }
        start = 0;
      } while (looping && !signal.aborted);
      if (!signal.aborted && request.mode === PREVIEW_MODE.play) {
        if (epoch !== undefined) {
          await waitUntil(epoch + (played * 1000) / sources.fps);
        }
        if (!signal.aborted) {
          setRequest({ mode: PREVIEW_MODE.still, start: last });
        }
      }
    };
    setError("");
    pendingDraw.current = pendingDraw.current
      .then(async () => {
        if (!signal.aborted) {
          await draw();
        }
      })
      .catch((reason) => {
        if (!signal.aborted) {
          sound?.stop();
          sound?.disconnect();
          sound = undefined;
          setError(
            reason instanceof Error
              ? reason.message
              : "Preview could not decode this frame"
          );
        }
      });
    return () => {
      controller.abort();
      sound?.stop();
      sound?.disconnect();
      window.clearTimeout(timer);
      wake?.();
    };
  }, [
    plan,
    length,
    sources,
    request,
    last,
    playbackMix,
    enabled,
    stills,
    onPlaybackFrame,
  ]);

  return {
    request,
    setRequest,
    error,
    canvas,
    enableSound,
    disableSound,
    soundEnabled,
  };
}
