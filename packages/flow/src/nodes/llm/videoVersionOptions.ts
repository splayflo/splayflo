import type { GenerationMeta } from "@/llmHistory/types";
import { VIDEO_RUN_DETAILS_MISSING_ERROR } from "./constants";
import type { PersistedVideoContext } from "./video/types";

export type VideoVersionOptions = {
  select: false;
  id: string;
  batchId: string;
  launchIndex: number;
  gen: GenerationMeta;
  startedAt: number;
  finishedAt: number;
  timeZone?: string;
};

/** Append options for one committed video, or why it cannot be appended. */
export function videoVersionOptions(
  jobId: string,
  context: PersistedVideoContext,
  mock: boolean,
  finishedAt: number,
  modality: "image" | "video" = "video"
): { ok: true; options: VideoVersionOptions } | { ok: false; error: string } {
  if (context.gen === undefined || context.startedAt === undefined) {
    return {
      ok: false,
      error:
        modality === "image"
          ? "Image run details are missing, so the image was not added to history"
          : VIDEO_RUN_DETAILS_MISSING_ERROR,
    };
  }
  return {
    ok: true,
    options: {
      select: false,
      id: jobId,
      batchId: context.batchId,
      launchIndex: context.launchIndex,
      gen: { ...context.gen, mock },
      startedAt: context.startedAt,
      ...(context.timeZone === undefined ? {} : { timeZone: context.timeZone }),
      // A clock set back across a reload must not produce a version that the
      // history validator rejects (it requires finishedAt >= startedAt).
      finishedAt: Math.max(finishedAt, context.startedAt),
    },
  };
}
