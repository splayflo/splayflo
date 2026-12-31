import { statSync } from "node:fs";
import { MESHY_T25_ENDPOINT } from "@splayflo/models/contracts/models/fal/meshyT25";
import {
  isModel3dDiagnostic,
  MODEL3D_NO_MATCH,
  SEGMENT_IMAGE_INVALID_RESULT,
  SEGMENT_IMAGE_NO_MATCH,
} from "@splayflo/wire";
import { isSynchronousJob } from "@/core/llm/isSynchronousJob";
import { isUnavailableMediaFile } from "@/domains/muse/media/isUnavailableMediaFile";
import { KIE_STATUS_UNAVAILABLE } from "@/domains/muse/store/constants";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { VideoJobRow } from "@/domains/muse/store/types";
import { announceGenerationBatch } from "./announceGenerationBatch";
import {
  type GenerationDispatchDeps,
  projectGenerationRun,
} from "./dispatchGenerationRun";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { targetOfBatch } from "./readGenerationBatchView";
import type { GenerationOwner } from "./types";

function hasReadyArtifact(row: VideoJobRow): boolean {
  if (
    row.artifactStatus !== "ready" ||
    row.artifactPath === null ||
    row.byteLength === null ||
    row.byteLength <= 0
  ) {
    return false;
  }
  try {
    const artifact = statSync(row.artifactPath);
    return artifact.isFile() && artifact.size === row.byteLength;
  } catch (cause) {
    if (isUnavailableMediaFile(cause)) {
      return false;
    }
    throw cause;
  }
}

function observedExecution(
  row: VideoJobRow,
  from: "executing" | "submission_unknown" | "result_unknown",
  diagnostic: string | null
) {
  const synchronous = isSynchronousJob(row.provider, row.modality);
  const recheckedKie =
    from === "result_unknown" &&
    diagnostic === KIE_STATUS_UNAVAILABLE &&
    row.provider === "kie" &&
    row.upstreamJobId !== null;
  if (row.status === "ready") {
    if (
      (from === "executing" && !synchronous) ||
      recheckedKie ||
      hasReadyArtifact(row)
    ) {
      return "succeeded";
    }
    return synchronous ? "result_unknown" : null;
  }
  if (recheckedKie && row.status === "failed") {
    return "failed";
  }
  if (from !== "executing") {
    return synchronous && row.status === "result_unknown"
      ? "result_unknown"
      : null;
  }
  if (row.status === "queued" || row.status === "running") {
    return null;
  }
  return row.status === "cancelled" ? "canceled" : row.status;
}

/** Reads the existing media row as execution evidence. The watcher remains
 * the only queued-host observer and this seam does not stage a result. */
export function observeGenerationMedia(
  deps: GenerationDispatchDeps,
  owner: GenerationOwner,
  runId: string
) {
  const { store, sync, sqlite } = deps;
  const row = readVideoJob(sqlite, runId);
  const run = store.getRun(owner, runId);
  if (
    !(row && run && isPairedGenerationMedia(run, row)) ||
    row.status === "queued"
  ) {
    return;
  }
  const from = run.execution;
  if (
    from === "result_unknown" &&
    run.diagnostic === KIE_STATUS_UNAVAILABLE &&
    run.noticeDismissedAt !== null
  ) {
    return;
  }
  if (
    from !== "executing" &&
    from !== "submission_unknown" &&
    from !== "result_unknown"
  ) {
    return;
  }
  const batch = store.getBatch(owner, run.batchId);
  const target = batch && targetOfBatch(batch);
  if (!target) {
    return;
  }
  const execution = observedExecution(row, from, run.diagnostic);
  const upstreamId =
    from === "executing" && run.providerJobId === null
      ? row.upstreamJobId
      : null;
  if ((execution === null || execution === from) && upstreamId === null) {
    return;
  }
  const { value, events } = sync.core.mutateGeneration(
    owner.personId,
    (mutation) => {
      let changed =
        upstreamId !== null &&
        store.recordProviderJob(owner, runId, upstreamId);
      if (execution !== null && execution !== from) {
        const diagnostic =
          execution === "succeeded"
            ? batch.phase === "finalized"
              ? (run.diagnostic ?? "result_recovered")
              : null
            : execution === "canceled"
              ? null
              : execution === "failed"
                ? run.recipe?.segmentImage === true &&
                  (row.error === SEGMENT_IMAGE_INVALID_RESULT ||
                    row.error === SEGMENT_IMAGE_NO_MATCH)
                  ? row.error
                  : (row.modality === "model" &&
                        row.error === MODEL3D_NO_MATCH) ||
                      parseDispatchContract(row.dispatchContract)
                        ?.endpointId === MESHY_T25_ENDPOINT
                    ? isModel3dDiagnostic(row.error)
                      ? row.error
                      : "model3d_provider_failed"
                    : "provider_failed"
                : execution === "result_unknown" &&
                    row.error === KIE_STATUS_UNAVAILABLE
                  ? KIE_STATUS_UNAVAILABLE
                  : execution;
        changed =
          store.settleMediaExecution(
            owner,
            runId,
            from,
            execution,
            diagnostic,
            execution === "failed" && run.diagnostic === KIE_STATUS_UNAVAILABLE
          ) || changed;
      }
      if (changed) {
        projectGenerationRun(deps, owner, target, mutation);
      }
      return changed;
    }
  );
  for (const event of events) {
    deps.announce(event);
  }
  if (value) {
    announceGenerationBatch(deps, owner, run.batchId);
  }
}
