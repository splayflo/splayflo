import type { GenerationActionCommand } from "@splayflo/wire";
import { isParkedKieJob } from "@/domains/muse/store/isParkedKieJob";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { GenerationAdmissionDeps } from "./acceptGenerationBatch";
import { announceGenerationBatch } from "./announceGenerationBatch";
import { projectGenerationRun } from "./dispatchGenerationRun";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { targetOfBatch } from "./readGenerationBatchView";
import { readSunoHistoryTarget } from "./readSunoHistoryTarget";
import { isSunoGenerationOutput } from "./sunoRunAudio";
import type { GenerationOwner } from "./types";

export type GenerationActionDeps = GenerationAdmissionDeps & {
  watchResult?: (runId: string) => void;
  discardSunoResult?: (runId: string) => Promise<void>;
};

/** Receipt and any reset share one commit. Only a fresh command can open
 * another window, and only after the previous attempt has blocked again. */
export function runGenerationAction(
  deps: GenerationActionDeps,
  owner: GenerationOwner,
  batchId: string,
  command: GenerationActionCommand
) {
  const { store, sqlite, sync } = deps;
  if (owner.world !== sync.world) {
    return undefined;
  }
  const { runId, action } = command;
  const { value, events } = sync.core.mutateGeneration(
    owner.personId,
    (mutation) => {
      const batch = store.getBatch(owner, batchId);
      const run = store.getRun(owner, runId);
      if (batch?.status !== "accepted" || run?.batchId !== batchId) {
        return null;
      }
      const suno = isSunoGenerationOutput(run.outputDecoder);
      const target = targetOfBatch(batch);
      let changed = false;
      let watch = false;
      let fresh = false;
      const receipt = store.recordAction(owner, { ...command, batchId }, () => {
        fresh = true;
        if (action === "dismiss") {
          const audio = run.sunoAudio;
          if (audio && run.deliveryReceipt?.status === "delivered") {
            const status = readSunoHistoryTarget(
              mutation,
              target,
              run.deliveryReceipt.versionId
            );
            if (status !== "present") {
              store.updateSunoAudio(owner, runId, audio, {
                ...audio,
                ...(status === "gone" || status === "version_gone"
                  ? { targetGone: true }
                  : { attachmentBlocked: "history_unreadable" }),
              });
            }
          }
          changed = store.dismissAttention(owner, runId);
        } else if (
          run.diagnostic !== "suno_result_expired" &&
          (run.sunoAudio === null || deps.now() < run.sunoAudio.deadlineAt)
        ) {
          const row = readVideoJob(sqlite, runId);
          const paired = row && isPairedGenerationMedia(run, row) ? row : null;
          if (suno) {
            const reopened = store.reopenSunoAudio(owner, runId, paired);
            changed = reopened.changed;
            watch =
              reopened.watch ||
              (action === "check" &&
                paired !== null &&
                run.noticeDismissedAt === null &&
                isParkedKieJob(paired));
          } else {
            if (action === "retry-result") {
              changed = store.reopenResult(owner, runId, paired);
            }
            watch =
              paired !== null &&
              (action === "check" || changed) &&
              !(isParkedKieJob(paired) && run.noticeDismissedAt !== null);
          }
        }
        if (changed && target) {
          projectGenerationRun(deps, owner, target, mutation);
        }
        return {
          ...command,
          batchId,
          status: "action",
          receipt: crypto.randomUUID(),
        };
      });
      return {
        receipt,
        changed,
        watch,
        fresh,
        discard: suno && changed && action === "dismiss",
      };
    }
  );
  for (const event of events) {
    deps.announce(event);
  }
  if (value?.discard) {
    deps.discardSunoResult?.(runId).catch(() => undefined);
  }
  if (value?.watch) {
    deps.watchResult?.(runId);
  }
  if (value?.changed) {
    announceGenerationBatch(deps, owner, batchId);
  }
  if (value?.fresh && (action === "check" || value.changed)) {
    deps.wake?.();
  }
  return value?.receipt;
}
