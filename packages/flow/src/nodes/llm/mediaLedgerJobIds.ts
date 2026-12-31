import { isRecord } from "@/utils/isRecord";
import { readAudioBatch } from "./video/readAudioBatch";
import { readImageBatch } from "./video/readImageBatch";
import { readModelBatch } from "./video/readModelBatch";
import { readVideoBatch } from "./video/readVideoBatch";
import type { PersistedJobEntry } from "./video/types";

function entryJobId(entry: PersistedJobEntry<unknown>): string {
  return entry.state === "settled" ? entry.jobId : entry.execution.jobId;
}

/**
 * The job of every entry the node data's media job ledgers hold, video, then
 * image, then 3D model, read as the job driver reads them (legacy `jobId` / `jobIds`
 * included): pending, observing and settled alike. What an import's Replace
 * cancels before it replaces the canvas (sync spec §12, Import step 3).
 * A running scene also contributes its image job IDs. Its unkeyed vision
 * requests are stopped by the scene controller, not the image-job cancel route.
 */
export function mediaLedgerJobIds(data: Record<string, unknown>): string[] {
  const scene =
    isRecord(data.sceneRun) &&
    data.sceneRun.status === "running" &&
    Array.isArray(data.sceneRun.calls)
      ? data.sceneRun.calls.flatMap((call) =>
          isRecord(call) && typeof call.jobId === "string" ? [call.jobId] : []
        )
      : [];
  return [
    ...scene,
    ...[
      ...(readVideoBatch(data)?.entries ?? []),
      ...(readImageBatch(data)?.entries ?? []),
      ...(readModelBatch(data)?.entries ?? []),
      ...(readAudioBatch(data)?.entries ?? []),
    ].map(entryJobId),
  ];
}
