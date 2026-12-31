import { generationRecoveryActions } from "@splayflo/wire";
import type { VideoObserverNotice } from "@/nodes/llm/useMediaJobBatch/useMediaJobBatch";
import { readGenerationObservation } from "@/storage/synced/readGenerationCommand";
import type { GenerationObservation } from "@/storage/synced/types";
import { isRecord } from "@/utils/isRecord";

export type GenerationProjection =
  | { kind: "absent" | "unrecognized" }
  | {
      kind: "known";
      active: GenerationObservation | null;
      finalized: GenerationObservation | null;
      attention: ReadonlyMap<string, GenerationNotice>;
      sunoActiveBatchId?: string;
    };

type GenerationNotice = ReturnType<typeof generationRecoveryActions> & {
  batchId: string;
  issue: VideoObserverNotice["issue"];
  sunoAudio?: true;
  diagnostic?: string;
};

export function readGenerationProjection(value: unknown): GenerationProjection {
  if (value === undefined) {
    return { kind: "absent" };
  }
  if (
    !isRecord(value) ||
    value.schemaVersion !== 1 ||
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0 ||
    !Array.isArray(value.attention) ||
    (value.sunoAttention !== undefined &&
      !Array.isArray(value.sunoAttention)) ||
    (value.recovery !== undefined && value.recovery !== "receipt_missing")
  ) {
    return { kind: "unrecognized" };
  }
  const active = readGenerationObservation(value.active);
  const finalized = readGenerationObservation(value.finalized);
  if (
    (value.active !== null &&
      (active === null || active.progress.phase === "finalized")) ||
    (value.finalized !== null && finalized?.progress.phase !== "finalized")
  ) {
    return { kind: "unrecognized" };
  }
  const attention = new Map<string, GenerationNotice>();
  const sunoAttention = value.sunoAttention ?? [];
  const sunoRuns = new Set<string>();
  for (const [index, notice] of [
    ...value.attention,
    ...sunoAttention,
  ].entries()) {
    const sidecar = index >= value.attention.length;
    if (
      !isRecord(notice) ||
      typeof notice.batchId !== "string" ||
      typeof notice.runId !== "string" ||
      notice.notice !== "open" ||
      (notice.canCheckAgain !== undefined &&
        typeof notice.canCheckAgain !== "boolean") ||
      (notice.canRetryResult !== undefined &&
        typeof notice.canRetryResult !== "boolean") ||
      (notice.sunoAudio !== undefined && notice.sunoAudio !== true) ||
      (sidecar
        ? notice.sunoAudio !== true ||
          sunoRuns.has(notice.runId) ||
          (attention.has(notice.runId) &&
            attention.get(notice.runId)?.batchId !== notice.batchId)
        : attention.has(notice.runId))
    ) {
      return { kind: "unrecognized" };
    }
    if (sidecar) {
      sunoRuns.add(notice.runId);
    }
    let issue: GenerationNotice["issue"];
    if (notice.execution === "failed") {
      issue =
        notice.diagnostic === "recipe_unreadable"
          ? "recipe_unreadable"
          : "failed";
    } else if (
      notice.execution === "result_unknown" &&
      notice.diagnostic === "kie_status_unavailable"
    ) {
      issue = "status_unavailable";
    } else {
      issue =
        notice.execution === "submission_unknown"
          ? "submission_unknown"
          : notice.output === "blocked" ||
              notice.delivery === "blocked" ||
              (notice.sunoAudio === true && notice.delivery === "delivered")
            ? "artifact_blocked"
            : notice.output === "invalid"
              ? "result_invalid"
              : notice.output === "missing" && notice.execution === "succeeded"
                ? "artifact_missing"
                : "result_unknown";
    }
    attention.set(notice.runId, {
      batchId: notice.batchId,
      issue,
      ...(notice.sunoAudio === true ? { sunoAudio: true } : {}),
      ...(typeof notice.diagnostic === "string"
        ? { diagnostic: notice.diagnostic }
        : {}),
      ...generationRecoveryActions({
        execution: notice.execution,
        output: notice.output,
        delivery: notice.delivery,
        diagnostic: notice.diagnostic,
        canCheckAgain: notice.canCheckAgain,
        canRetryResult: notice.canRetryResult,
      }),
    });
  }
  for (const batch of [active, finalized]) {
    if (
      batch?.runs.some(
        ({ runId, notice }) =>
          notice === "open" && attention.get(runId)?.batchId !== batch.batchId
      )
    ) {
      return { kind: "unrecognized" };
    }
  }
  if (value.recovery === "receipt_missing") {
    return { kind: "unrecognized" };
  }
  return {
    kind: "known",
    active,
    finalized,
    attention,
    ...(active?.target.kind === "audio" &&
    value.sunoActiveBatchId === active.batchId
      ? { sunoActiveBatchId: active.batchId }
      : {}),
  };
}
