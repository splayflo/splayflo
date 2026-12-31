import type { GenerationMutation } from "@splayflo/sync";
import { summarizeGenerationRuns } from "@splayflo/wire";
import type { createGenerationStore } from "./createGenerationStore";
import {
  readGenerationRunView,
  targetOfBatch,
} from "./readGenerationBatchView";
import { readGenerationTarget } from "./readGenerationTarget";
import type { GenerationOwner } from "./types";

type Store = ReturnType<typeof createGenerationStore>;

/** Settle the active slot and cursor together in the caller's trusted transaction. */
export function finalizeGenerationBatch(
  store: Store,
  mutation: GenerationMutation,
  owner: GenerationOwner,
  batchId: string,
  now: number
): boolean {
  const batch = store.getBatch(owner, batchId);
  if (!batch || batch.status !== "accepted" || batch.finalizationReceipt) {
    return false;
  }
  const target = targetOfBatch(batch);
  if (!target) {
    return false;
  }
  const runs = store.listRuns(owner, batchId);
  const { outcome } =
    summarizeGenerationRuns(
      runs.map((run) => readGenerationRunView(run)),
      "finalized",
      target.kind
    ) ?? {};
  if (!outcome) {
    return false;
  }

  const history =
    runs.some(
      ({ deliveryReceipt }) => deliveryReceipt?.status === "delivered"
    ) && readGenerationTarget(mutation, target).ok
      ? mutation.readHistory(target)
      : null;
  let cursorRunId: string | null = null;
  if (history?.kind === "present") {
    const candidates = runs.flatMap(
      ({ deliveryReceipt, runId, launchIndex }) =>
        deliveryReceipt?.status === "delivered" &&
        history.record.versions.some(
          ({ id, number }) =>
            id === deliveryReceipt.versionId &&
            number === deliveryReceipt.number
        )
          ? [{ runId, launchIndex, number: deliveryReceipt.number }]
          : []
    );
    candidates.sort(
      (a, b) =>
        (target.kind === "text" ? 0 : b.launchIndex - a.launchIndex) ||
        b.number - a.number
    );
    const cursor = candidates[0];
    if (cursor !== undefined) {
      cursorRunId = cursor.runId;
      const selected = mutation.writeHistory(
        target,
        {
          ...history.record,
          selectedVersionId: cursor.runId,
          updatedAt:
            history.record.selectedVersionId === cursor.runId
              ? history.record.updatedAt
              : now,
        },
        { batchId, number: cursor.number }
      );
      if (selected.kind !== "present") {
        throw new Error("Generation history could not select its batch result");
      }
    }
  }
  if (!store.finalize(owner, batchId, { outcome, cursorRunId })) {
    throw new Error("Generation batch could not record its finalization");
  }
  if (cursorRunId !== null) {
    mutation.touchCanvas(target, now);
  }
  return true;
}
