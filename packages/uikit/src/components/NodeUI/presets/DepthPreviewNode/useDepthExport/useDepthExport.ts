import { useEffect, useRef, useState } from "react";
import type {
  DepthExportFile,
  DepthExportFormat,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";
import { exportDepthLoop } from "@/components/NodeUI/presets/DepthPreviewNode/export/exportDepthLoop";

/** What a loop is made from, fixed when the export starts. */
export type DepthExportInputs = Omit<
  Parameters<typeof exportDepthLoop>[0],
  "format" | "signal" | "onProgress"
>;

export type DepthExport = {
  /** The export being made: its format and frames done of all. */
  running: { format: DepthExportFormat; done: number; total: number } | null;
  error: string | null;
  start: (format: DepthExportFormat) => void;
  stop: () => void;
};

/**
 * Download ▾ MP4 or GIF: one export at a time, made from the inputs as they
 * were at the press and handed to `onFile`. Stop or leaving the card cancels
 * it, and a file finishing after that is dropped.
 */
export function useDepthExport({
  inputs,
  onFile,
  exportFile = exportDepthLoop,
}: {
  /** Null while the pair cannot draw. */
  inputs: DepthExportInputs | null;
  onFile: (file: DepthExportFile) => void;
  /** Tests pass their own; the card encodes with `exportDepthLoop`. */
  exportFile?: typeof exportDepthLoop;
}): DepthExport {
  const [running, setRunning] = useState<DepthExport["running"]>(null);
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

  const make = async (format: DepthExportFormat) => {
    if (!inputs || run.current) {
      return;
    }
    const controller = new AbortController();
    run.current = controller;
    setError(null);
    setRunning({ format, done: 0, total: 1 });
    try {
      const file = await exportFile({
        ...inputs,
        format,
        signal: controller.signal,
        onProgress: (done, total) => {
          if (run.current === controller) {
            setRunning({ format, done, total });
          }
        },
      });
      if (run.current === controller) {
        run.current = null;
        setRunning(null);
        onFile(file);
      }
    } catch (failure) {
      if (run.current === controller) {
        run.current = null;
        setRunning(null);
        setError(
          failure instanceof Error
            ? failure.message
            : "The loop could not be exported"
        );
      }
    }
  };

  return {
    running,
    error,
    start: (format) => {
      make(format);
    },
    stop: () => {
      const controller = run.current;
      run.current = null;
      controller?.abort();
      setRunning(null);
    },
  };
}
