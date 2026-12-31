import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { GenerationDispatchDeps } from "./dispatchGenerationRun";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import type { GenerationOwner } from "./types";

/** A crash before this receipt can repeat a cancel of the same remote ID. */
export async function deliverGenerationCancellation(
  deps: GenerationDispatchDeps,
  owner: GenerationOwner,
  batchId: string,
  runId: string
): Promise<boolean> {
  const batch = deps.store.getBatch(owner, batchId);
  const run = deps.store.getRun(owner, runId);
  const job = readVideoJob(deps.sqlite, runId);
  if (
    !batch ||
    batch.stopRequestedAt === null ||
    run?.batchId !== batchId ||
    run.delivery === "delivered" ||
    !job ||
    !isPairedGenerationMedia(run, job)
  ) {
    return false;
  }
  if (!(await deps.mediaWorker.cancelGeneration?.(runId, owner.personId))) {
    return false;
  }
  deps.store.recordAction(
    owner,
    { batchId, runId, commandId: `cancel:${runId}`, action: "cancel-upstream" },
    () => ({ status: "settled" })
  );
  return true;
}
