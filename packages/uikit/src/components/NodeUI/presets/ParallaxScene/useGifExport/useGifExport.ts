import { useEffect, useRef, useState } from "react";
import { exportScene } from "@/components/NodeUI/presets/ParallaxScene/export/exportScene";
import type {
  ParallaxExportFile,
  SceneFrame,
  SceneMove,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type GifExport = {
  progress: { done: number; total: number } | null;
  error: string | null;
  start: () => void;
};

/**
 * Download ▾ GIF: the scene's own 480 px, 20 fps copy, made here and handed
 * to `onFile`; it never changes the output. Leaving cancels it, and a file
 * finishing after that is dropped.
 */
export function useGifExport({
  frame,
  move,
  onFile,
  exportFile = exportScene,
}: {
  frame: SceneFrame | null;
  move: SceneMove;
  onFile: (file: ParallaxExportFile) => void;
  /** Tests pass their own; the app encodes with `exportScene`. */
  exportFile?: typeof exportScene;
}): GifExport {
  const [progress, setProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const run = useRef<AbortController | null>(null);

  useEffect(
    () => () => {
      const controller = run.current;
      run.current = null;
      controller?.abort();
    },
    []
  );

  const make = async () => {
    if (!frame || run.current) {
      return;
    }
    const controller = new AbortController();
    run.current = controller;
    setError(null);
    setProgress({ done: 0, total: 1 });
    try {
      const file = await exportFile({
        frame,
        move,
        format: "gif",
        signal: controller.signal,
        onProgress: (done, total) => {
          if (run.current === controller) {
            setProgress({ done, total });
          }
        },
      });
      if (run.current === controller) {
        run.current = null;
        setProgress(null);
        onFile(file);
      }
    } catch (failure) {
      if (run.current === controller) {
        run.current = null;
        setProgress(null);
        setError(
          failure instanceof Error
            ? failure.message
            : "The GIF could not be made"
        );
      }
    }
  };

  return {
    progress,
    error,
    start: () => {
      make();
    },
  };
}
