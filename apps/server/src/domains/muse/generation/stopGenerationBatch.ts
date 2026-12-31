import type { GenerationStop } from "@splayflo/wire";
import { TERMINAL_ROW_TTL_MS } from "@/domains/muse/store/constants";
import { casTerminalVideoJob } from "@/domains/muse/store/sql/casTerminalVideoJob";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import { GENERATION_PREPARATION_TOKEN_PREFIX } from "@/domains/muse/store/sql/reserveGenerationMediaPreparation";
import type { GenerationAdmissionDeps } from "./acceptGenerationBatch";
import { announceGenerationBatch } from "./announceGenerationBatch";
import { projectGenerationRun } from "./dispatchGenerationRun";
import {
  readGenerationBatchView,
  targetOfBatch,
} from "./readGenerationBatchView";
import type { GenerationOwner } from "./types";

export type GenerationStopDeps = GenerationAdmissionDeps & {
  stopText?: (personId: string, runId: string) => void;
  stopMediaPreparation?: (runId: string) => void;
};

/** Stop and the final dispatch claim share the sync core's write transaction. */
export function stopGenerationBatch(
  deps: GenerationStopDeps,
  owner: GenerationOwner,
  batchId: string,
  proposal: GenerationStop | null
) {
  const { sqlite, store, sync } = deps;
  if (owner.world !== sync.world) {
    return undefined;
  }
  const { value, events } = sync.core.mutateGeneration(
    owner.personId,
    (mutation) => {
      const previous = store.getBatch(owner, batchId);
      if (!(previous || proposal)) {
        return null;
      }
      const runs = previous ? store.listRuns(owner, batchId) : [];
      const stopped = store.stop(owner, batchId, proposal?.runIds ?? []);
      if (!stopped) {
        return null;
      }
      const text: string[] = [];
      const preparations: string[] = [];
      const changed = previous?.revision !== stopped.revision;
      if (changed && previous?.status === "accepted") {
        for (const run of runs) {
          if (run.kind === "text" && run.execution === "executing") {
            if (
              store.settleTextExecution(
                owner,
                run.runId,
                "executing",
                "canceled",
                "stopped"
              )
            ) {
              sqlite
                .prepare(`
              UPDATE usage_records SET status = 'cancelled', durationMs = ? - createdAt
              WHERE jobId = ? AND personId = ? AND kind = 'stream' AND status = 'running'
            `)
                .run(deps.now(), run.runId, owner.personId);
              text.push(run.runId);
            }
          } else if (
            run.execution === "waiting" &&
            previous.acceptedStoreId === mutation.storeId
          ) {
            const job = readVideoJob(sqlite, run.runId);
            const preparing =
              job?.provider === "kie" &&
              job.bootToken.startsWith(GENERATION_PREPARATION_TOKEN_PREFIX);
            if (
              job?.ownerId === owner.personId &&
              job.modality === run.kind &&
              job.provider === run.recipe?.provider &&
              job.model === run.recipe?.model &&
              job.status === "queued" &&
              job.dispatchedAt === null &&
              job.upstreamJobId === null &&
              (job.capacityHeldUntil === 0 || preparing)
            ) {
              casTerminalVideoJob(sqlite, {
                jobId: run.runId,
                status: "cancelled",
                from: ["queued"],
                retainHold: false,
                now: deps.now(),
                ttlMs: TERMINAL_ROW_TTL_MS,
              });
              if (preparing) {
                preparations.push(run.runId);
              }
            }
          }
        }
        const target = targetOfBatch(stopped);
        if (target) {
          projectGenerationRun(deps, owner, target, mutation);
        }
      }
      const current = store.getBatch(owner, batchId);
      if (!current) {
        throw new Error("Stopped generation lost its receipt");
      }
      return {
        reply: readGenerationBatchView(
          store,
          owner,
          current,
          previous !== undefined
        ),
        text,
        preparations,
        changed,
      };
    }
  );
  for (const runId of value?.preparations ?? []) {
    deps.stopMediaPreparation?.(runId);
  }
  for (const event of events) {
    deps.announce(event);
  }
  if (value?.changed) {
    for (const runId of value.text) {
      deps.stopText?.(owner.personId, runId);
    }
    announceGenerationBatch(deps, owner, batchId);
    deps.wake?.();
  }
  return value?.reply;
}
