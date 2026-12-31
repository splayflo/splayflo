import type { GenerationMutation } from "@splayflo/sync";
import type { targetOfBatch } from "./readGenerationBatchView";
import { readGenerationTarget } from "./readGenerationTarget";
import type { GenerationOwner } from "./types";

export type SunoHistoryTargetStatus =
  | "gone"
  | "version_gone"
  | "unreadable"
  | "present";

export type SunoHistoryTargetReader = (
  owner: GenerationOwner,
  batchId: string,
  versionId: string
) => SunoHistoryTargetStatus;

export function readSunoHistoryTarget(
  mutation: GenerationMutation,
  target: ReturnType<typeof targetOfBatch>,
  versionId: string
): SunoHistoryTargetStatus {
  if (!target) {
    return "gone";
  }
  const history = mutation.readHistory(target);
  if (history.kind === "unreadable") {
    return "unreadable";
  }
  if (!readGenerationTarget(mutation, target).ok) {
    return "gone";
  }
  if (
    history.kind !== "present" ||
    !history.record.versions.some(({ id }) => id === versionId)
  ) {
    return "version_gone";
  }
  return mutation.hasHistoryAudioAttachment(target, versionId)
    ? "present"
    : "unreadable";
}
