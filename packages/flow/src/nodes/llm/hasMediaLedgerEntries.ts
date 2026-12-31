import { hasGenerationGuard } from "@splayflo/wire";
import { isRecord } from "@/utils/isRecord";
import { readAudioBatch } from "./video/readAudioBatch";
import { readImageBatch } from "./video/readImageBatch";
import { readModelBatch } from "./video/readModelBatch";
import { readVideoBatch } from "./video/readVideoBatch";

/**
 * True when node data carries any persisted media job ledger entry, image,
 * video or 3D model. A node or canvas holding one may not be deleted: the entry is the
 * only record of a job that may still bill or deliver.
 */
export function hasMediaLedgerEntries(data: Record<string, unknown>): boolean {
  if (hasGenerationGuard(data.generation)) {
    return true;
  }
  if (
    isRecord(data.sceneRun) &&
    data.sceneRun.status === "running" &&
    Array.isArray(data.sceneRun.calls) &&
    data.sceneRun.calls.length > 0
  ) {
    return true;
  }
  if ((readAudioBatch(data)?.entries.length ?? 0) > 0) {
    return true;
  }
  const video = readVideoBatch(data);
  if (video !== null && video.entries.length > 0) {
    return true;
  }
  const image = readImageBatch(data);
  if (image !== null && image.entries.length > 0) {
    return true;
  }
  const model = readModelBatch(data);
  return model !== null && model.entries.length > 0;
}
