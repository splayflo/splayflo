import type { Blob } from "node:buffer";
import { createSlots } from "@/domains/muse/watcher/createSlots";
import {
  type GenerationMediaMeasurementFailure,
  UNREADABLE_GENERATION_MEDIA,
} from "./readGenerationMediaBytes";

export type TimedMediaRequest = {
  kind: "audio" | "video";
  file: Blob;
  name: string;
  expectedHash?: string;
  outputMime?: string;
  requireAudioFrames?: true;
};

export type MeasuredTimedMedia = {
  assetId: string;
  size: number;
  name: string;
  durationMs: number;
} & (
  | { kind: "audio"; mime: "audio/wav" | "audio/mpeg" }
  | {
      kind: "video";
      mime: "video/mp4" | "video/webm";
      width: number;
      height: number;
    }
);

type TimedMediaMeasurement =
  | { ok: true; media: MeasuredTimedMedia }
  | GenerationMediaMeasurementFailure;

export function createTimedMediaMeasurer(
  createWorker: () => Worker,
  deadlineMs: number
) {
  const slots = createSlots(2);
  const waitForSlot = new AbortController().signal;

  return async (request: TimedMediaRequest): Promise<TimedMediaMeasurement> => {
    const release = await slots.take(waitForSlot);
    try {
      const deadline = performance.now() + deadlineMs;
      const worker = createWorker();
      return await new Promise((resolve) => {
        let result: TimedMediaMeasurement = UNREADABLE_GENERATION_MEDIA;
        let terminating = false;
        const stop = (
          outcome: TimedMediaMeasurement = UNREADABLE_GENERATION_MEDIA
        ) => {
          if (terminating) {
            return;
          }
          terminating = true;
          result = outcome;
          clearTimeout(timer);
          worker.terminate();
        };
        const timer = setTimeout(
          stop,
          Math.max(0, deadline - performance.now())
        );
        // Hold the slot until Bun acknowledges termination, including on timeout.
        worker.addEventListener(
          "close",
          () => {
            clearTimeout(timer);
            resolve(result);
          },
          { once: true }
        );
        worker.addEventListener("error", (event) => {
          event.preventDefault();
          stop();
        });
        worker.addEventListener("messageerror", () => stop());
        worker.addEventListener(
          "message",
          (event: MessageEvent<TimedMediaMeasurement>) => {
            stop(
              performance.now() < deadline
                ? event.data
                : UNREADABLE_GENERATION_MEDIA
            );
          },
          { once: true }
        );
        try {
          worker.postMessage(request);
        } catch {
          stop();
        }
      });
    } catch {
      return UNREADABLE_GENERATION_MEDIA;
    } finally {
      release();
    }
  };
}

export const measureTimedMedia = createTimedMediaMeasurer(
  () =>
    new Worker(
      new URL(
        import.meta.url.endsWith(".js")
          ? "./measureTimedMedia.worker.js"
          : "./measureTimedMedia.worker.ts",
        import.meta.url
      ),
      { env: {} }
    ),
  30_000
);
