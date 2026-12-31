import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import { isRecord } from "@/utils/isRecord";
import { readVideoBatch } from "./video/readVideoBatch";

export type VideoJobNodeState = {
  prompt: string;
  source: MediaRef | null;
  media: MediaRef | null;
  jobIds: string[];
  runId: number;
};

export function getVideoJobNodeState(data: unknown): VideoJobNodeState {
  if (!isRecord(data)) {
    return { prompt: "", source: null, media: null, jobIds: [], runId: 0 };
  }
  const batch = readVideoBatch(data);
  const jobIds =
    batch?.entries.map((entry) =>
      entry.state === "settled" ? entry.jobId : entry.execution.jobId
    ) ?? [];
  return {
    prompt: typeof data.prompt === "string" ? data.prompt : "",
    source: toMediaRef(data.source) ?? null,
    media: toMediaRef(data.media) ?? null,
    jobIds,
    runId: typeof data.runId === "number" ? data.runId : 0,
  };
}
