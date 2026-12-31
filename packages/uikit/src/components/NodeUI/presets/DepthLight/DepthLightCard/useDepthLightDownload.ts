import { useCallback, useEffect, useRef, useState } from "react";
import type {
  DepthLighting,
  DepthLightMoment,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { exportDepthLightStill } from "@/components/NodeUI/presets/DepthLight/export/exportDepthLightStill";
import { exportDepthLightVideo } from "@/components/NodeUI/presets/DepthLight/export/exportDepthLightVideo";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";

type Inputs = {
  pictureSrc: string;
  depthSrc: string;
  convention: DepthConvention;
  lighting: DepthLighting | null;
};

export type DepthLightDownload = {
  /** The file being made: a GIF's frames done of all, or a PNG (no count). */
  running: { kind: "png" | "gif"; done: number; total: number } | null;
  error: string | null;
  startPng: (moment: DepthLightMoment) => void;
  startGif: () => void;
  stop: () => void;
};

/** Makes the files the card saves itself, a PNG of the shown moment or a GIF, from the wired pair. */
export function useDepthLightDownload({
  inputs,
  onFile,
}: {
  inputs: Inputs | null;
  onFile: (file: { blob: Blob; name: string }) => void;
}): DepthLightDownload {
  const [running, setRunning] = useState<DepthLightDownload["running"]>(null);
  const [error, setError] = useState<string | null>(null);
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(
    async (
      kind: "png" | "gif",
      make: (signal: AbortSignal) => Promise<{ blob: Blob; name: string }>
    ) => {
      controller.current?.abort();
      const next = new AbortController();
      controller.current = next;
      setError(null);
      setRunning({ kind, done: 0, total: 1 });
      try {
        const file = await make(next.signal);
        if (!next.signal.aborted) {
          onFile(file);
        }
      } catch (reason) {
        if (!next.signal.aborted) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      } finally {
        if (controller.current === next) {
          controller.current = null;
          setRunning(null);
        }
      }
    },
    [onFile]
  );

  return {
    running,
    error,
    startPng: (moment) => {
      if (!inputs) {
        return;
      }
      run("png", async (signal) => {
        const still = await exportDepthLightStill({
          ...inputs,
          moment,
          signal,
        });
        return {
          blob: still.blob,
          name: `depth-light_${moment}_${still.width}x${still.height}.png`,
        };
      });
    },
    startGif: () => {
      if (!inputs) {
        return;
      }
      run("gif", async (signal) => {
        const file = await exportDepthLightVideo({
          ...inputs,
          format: "gif",
          signal,
          onProgress: (done, total) =>
            setRunning((current) =>
              current ? { ...current, done, total } : current
            ),
        });
        return { blob: file.blob, name: file.name };
      });
    },
    stop: () => controller.current?.abort(),
  };
}
