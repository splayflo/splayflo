import type { GenerationProjectionSource } from "@splayflo/sync";
import { isRecord } from "@/types/typeguards/isRecord";
import type { createGenerationStore } from "./createGenerationStore";
import {
  readAcceptedGeneration,
  readGenerationRunView,
  targetOfBatch,
} from "./readGenerationBatchView";
import { isSunoGenerationOutput } from "./sunoRunAudio";

/** Clients only supply a hint that a receipt was lost. SQL supplies every
 * displayed execution, and a client hint can never create a runnable row. */
export function createGenerationProjection(
  store: ReturnType<typeof createGenerationStore>,
  world: string
): GenerationProjectionSource {
  return ({ personId, observed, ...target }) => {
    const owner = { personId, world };
    const batches = store.listTargetBatches(owner, target);
    if (batches.length === 0) {
      return isRecord(observed)
        ? {
            schemaVersion: 1,
            revision: 0,
            active: null,
            finalized: null,
            attention: [],
            recovery: "receipt_missing",
          }
        : null;
    }
    const knownTarget = batches[0] ? targetOfBatch(batches[0]) : null;
    const activeId = knownTarget
      ? store.getActiveBatchId(owner, knownTarget)
      : null;
    const summaries = batches.map((batch) =>
      readAcceptedGeneration(store, owner, batch)
    );
    const active =
      summaries.find(({ batchId }) => batchId === activeId) ?? null;
    const isSunoRun = (runId: string) => {
      const run = store.getRun(owner, runId);
      return run &&
        (isSunoGenerationOutput(run.outputDecoder) ||
          run.diagnostic === "suno_result_expired")
        ? run
        : undefined;
    };
    const sunoAttention = summaries.flatMap(({ batchId, target, runs }) =>
      target.kind === "audio"
        ? runs.flatMap((view) => {
            const suno = isSunoRun(view.runId);
            if (!suno) {
              return [];
            }
            const notice = readGenerationRunView(suno, false, true);
            return notice.notice === "open"
              ? [
                  {
                    batchId,
                    ...notice,
                    sunoAudio: true,
                    ...store.sunoRecoveryActions(owner, view.runId),
                  },
                ]
              : [];
          })
        : []
    );
    return {
      schemaVersion: 1,
      revision: summaries.reduce(
        (revision, batch) => revision + batch.revision,
        0
      ),
      active,
      ...(active?.target.kind === "audio" &&
      active.runs.some(({ runId }) => isSunoRun(runId))
        ? { sunoActiveBatchId: active.batchId }
        : {}),
      finalized:
        summaries.find(({ progress }) => progress.phase === "finalized") ??
        null,
      attention: summaries.flatMap(({ batchId, runs }) =>
        runs
          .filter(({ notice }) => notice === "open")
          .map((run) => ({ batchId, ...run }))
      ),
      ...(sunoAttention.length ? { sunoAttention } : {}),
    };
  };
}
