import * as React from "react";
import type { FlowStorage } from "@/storage/types";
import { CANVAS_UPDATING } from "./createLeavePreparation";
import { useFlowLeavePreparation } from "./FlowPersistenceContext";

type RenderMedia = Pick<FlowStorage["media"], "get" | "put">;

export type ObserveRenderWrites<
  Media extends RenderMedia = FlowStorage["media"],
> = (signal: AbortSignal, isCurrent?: () => boolean) => Media;

/** Tracks the real local work, including preparation and its result write. */
export function useTransientCanvasRun<
  Args extends unknown[],
  Result,
  Media extends RenderMedia,
>(
  label: string,
  media: Media,
  run: (
    observeWrites: ObserveRenderWrites<Media>,
    ...args: Args
  ) => Promise<Result>
): (...args: Args) => Promise<Result | { ok: false; error: string }> {
  const preparation = useFlowLeavePreparation();
  return React.useCallback(
    (...args: Args): Promise<Result | { ok: false; error: string }> => {
      if (preparation === null) {
        return run(() => media, ...args);
      }
      const finish = preparation.begin(label);
      if (finish === null) {
        return Promise.resolve({ ok: false, error: CANVAS_UPDATING });
      }
      let failure: Error | undefined;
      const observeWrites: ObserveRenderWrites<Media> = (
        signal,
        isCurrent
      ) => ({
        ...media,
        put: async (blob, options) => {
          try {
            return await media.put(blob, options);
          } catch (error) {
            if (
              options?.deviceOnly &&
              !signal.aborted &&
              (isCurrent === undefined || isCurrent())
            ) {
              failure ??= new Error(
                `Could not save the result of ${label}. Check storage and render again.`
              );
            }
            throw error;
          }
        },
      });
      const runTracked = async () => {
        try {
          return await run(observeWrites, ...args);
        } catch (error) {
          failure ??= new Error(
            `Could not finish ${label}. Check the canvas and try again.`
          );
          throw error;
        } finally {
          finish(failure);
        }
      };
      return runTracked();
    },
    [label, media, preparation, run]
  );
}
