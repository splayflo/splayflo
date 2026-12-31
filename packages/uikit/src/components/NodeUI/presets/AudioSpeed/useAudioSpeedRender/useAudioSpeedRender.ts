import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AudioSpeedOutputSettings,
  AudioSpeedRenderFile,
  AudioSpeedRenderInput,
} from "@/components/NodeUI/presets/AudioSpeed/types";

export function useAudioSpeedRender(
  input: AudioSpeedRenderInput | null,
  settings: AudioSpeedOutputSettings,
  onFile?: (file: AudioSpeedRenderFile) => void
) {
  const active = useRef<AbortController | null>(null);
  const reported = useRef<AudioSpeedRenderFile | null>(null);
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    input: AudioSpeedRenderInput;
    settings: AudioSpeedOutputSettings;
    file: AudioSpeedRenderFile;
  }>();

  useEffect(
    () => () => {
      const run = active.current;
      active.current = null;
      run?.abort();
    },
    []
  );

  const file = useMemo(() => {
    if (
      !(result && input) ||
      result.settings.fps !== settings.fps ||
      result.settings.resolution !== settings.resolution
    ) {
      return null;
    }
    const previous = result.input;
    const matches =
      previous.audio === input.audio &&
      previous.video === input.video &&
      previous.start === input.start &&
      previous.duration === input.duration &&
      (previous.curve === input.curve ||
        (previous.curve.length === input.curve.length &&
          previous.curve.every(
            (point, index) =>
              point.position === input.curve[index]?.position &&
              point.rate === input.curve[index]?.rate
          )));
    return matches ? result.file : null;
  }, [input, result, settings.fps, settings.resolution]);

  useEffect(() => {
    if (file && onFile && file !== reported.current) {
      reported.current = file;
      onFile(file);
    }
  }, [file, onFile]);

  return {
    file,
    progress,
    error,
    async start() {
      if (!input || active.current) {
        return;
      }
      const run = new AbortController();
      active.current = run;
      setError(null);
      setProgress({ done: 0, total: 1 });
      try {
        const { renderAudioSpeed } = await import(
          "@/components/NodeUI/presets/AudioSpeed/renderAudioSpeed"
        );
        const rendered = await renderAudioSpeed(
          input,
          settings,
          run.signal,
          (done, total) => {
            if (active.current === run) {
              setProgress({ done, total });
            }
          }
        );
        if (active.current === run) {
          setResult({ input, settings, file: rendered });
        }
      } catch (failure) {
        if (active.current === run) {
          setError(
            failure instanceof Error
              ? failure.message
              : "The video could not be rendered."
          );
        }
      } finally {
        if (active.current === run) {
          active.current = null;
          setProgress(null);
        }
      }
    },
    stop() {
      const run = active.current;
      active.current = null;
      run?.abort();
      setProgress(null);
    },
  };
}
