import { MESHY_T25_MODEL } from "@splayflo/models/contracts/models/fal/meshyT25";
import { model3dDiagnosticMessage } from "@splayflo/wire";
import { readImageAlpha } from "@splayflo/models/contracts/media/readImageAlpha";
import { llmMockEnabled } from "@splayflo/uikit";
import { isClientJobId } from "@splayflo/wire";
import type { MediaRef } from "@/assets/types";
import { replacementResultMime } from "@/nodes/replace/replacementResultMime";
import type { FlowStorage } from "@/storage/types";
import { ABORTED_ERROR } from "@/stores/flowNodeRunners";
import { $modelCatalog } from "@/stores/modelCatalog";
import { abortableSleep } from "./abortableSleep";
import { commitMediaBlob } from "./commitMediaBlob";
import {
  IMAGE_CAPACITY_WAIT_MS,
  IMAGE_RESULT_EXPIRED_ERROR,
  MAX_SUBMIT_RESENDS,
} from "./constants";
import { migratePersistedOperationSubmit } from "./inputRouting/migratePersistedOperationSubmit";
import { nextPollDelayMs } from "./nextPollDelayMs";
import { saveFailureMessage } from "./saveFailureMessage";
import { toSubmitTransportInput } from "./toSubmitTransportInput";
import type {
  JobChangeMark,
  MediaJobAdapter,
  MediaJobModality,
  VideoSubmitResult,
} from "./types";
import {
  type CancelLedgerAction,
  cancelLedgerAction,
} from "./video/cancelLedgerAction";
import type {
  MediaJobNotice,
  RunVideoIterationOutcome,
  VideoLedgerAction,
} from "./video/ledgerTypes";
import { resultLedgerAction } from "./video/resultLedgerAction";
import { statusLedgerAction } from "./video/statusLedgerAction";
import type { MediaExecutionTarget } from "./video/types";

export type RunMediaJobIterationArgs = {
  /** The job's kind: how its result is committed and how it waits. */
  modality: MediaJobModality;
  adapter: MediaJobAdapter;
  execution: MediaExecutionTarget;
  /** Reads a source blob by its asset id: the storage's `media.get`. */
  get: FlowStorage["media"]["get"];
  /** Stores a result and returns its hash: the storage's `media.put`. */
  put: FlowStorage["media"]["put"];
  signal: AbortSignal;
  onLedger: (action: VideoLedgerAction) => Promise<void>;
  /** What the node shows while the run waits; nothing here is persisted. */
  onNotice?: (notice: MediaJobNotice) => void;
  sleep?: (ms: number) => Promise<void>;
  /** The clock an image run's capacity wait is measured on. */
  now?: () => number;
};

/** One run's collaborators, handed from stage to stage. */
type Iteration = {
  modality: MediaJobModality;
  adapter: MediaJobAdapter;
  resolveSource: (ref: MediaRef) => Promise<Blob | null>;
  put: FlowStorage["media"]["put"];
  signal: AbortSignal;
  onLedger: (action: VideoLedgerAction) => Promise<void>;
  notify: (notice: MediaJobNotice) => void;
  sleep: (ms: number) => Promise<void>;
  now: () => number;
};

type SubmitTarget = Extract<MediaExecutionTarget, { kind: "submit" }>;
type ResumeTarget = Extract<MediaExecutionTarget, { kind: "resume" }>;
type CancelTarget = Extract<MediaExecutionTarget, { kind: "cancel" }>;

const ABORTED: RunVideoIterationOutcome = { kind: "done", outcome: "aborted" };

/**
 * Waits for a ring for this job, or a fresh stream after a drop. While the
 * stream is down the node says "Reconnecting…". False when Stop ended it.
 */
async function waitForRing(
  it: Iteration,
  jobId: string,
  mark: JobChangeMark
): Promise<boolean> {
  try {
    await it.adapter.waitForChange(jobId, mark, {
      signal: it.signal,
      open: true,
      onConnection: (state) => {
        // Display only, and it must never throw: the stream calls every
        // waiting run's callback in turn, and a throw would strand the rest.
        try {
          it.notify({ type: "connection", jobId, state });
        } catch {
          // The node keeps showing its last state; the wait goes on.
        }
      },
    });
    return true;
  } catch {
    return false;
  }
}

async function pollUntilDone(
  it: Iteration,
  execution: ResumeTarget
): Promise<RunVideoIterationOutcome> {
  const clientMinted = isClientJobId(execution.jobId);
  let pollAttempt = 0;

  while (true) {
    if (it.signal.aborted) {
      return ABORTED;
    }
    // Taken before the read: a ring that lands while the read is in flight
    // still wakes the wait below.
    const mark = it.adapter.changeMark(execution.jobId, { open: true });

    let statusOutcome: Awaited<ReturnType<MediaJobAdapter["status"]>>;
    try {
      statusOutcome = await it.adapter.status(execution.jobId, it.signal);
    } catch {
      statusOutcome = { ok: false, code: "retryable", error: "Network error" };
    }
    if (it.signal.aborted) {
      return ABORTED;
    }
    noticeConnection(it, execution.jobId, statusOutcome);
    if (statusOutcome.ok) {
      const { status, warnings } = statusOutcome.status;
      if (status === "ready" && warnings !== undefined && warnings.length > 0) {
        it.notify({ type: "warnings", jobId: execution.jobId, warnings });
      }
    }
    if (
      it.modality === "image" &&
      !statusOutcome.ok &&
      statusOutcome.code === "prevented"
    ) {
      return settleExpired(it, execution);
    }

    const action = statusLedgerAction(statusOutcome, execution, {
      clientMinted,
    });

    if (action.type === "keep_pending" && action.fetchResult) {
      let resultAttempt = 0;
      while (true) {
        let resultOutcome: Awaited<ReturnType<MediaJobAdapter["result"]>>;
        try {
          resultOutcome = await it.adapter.result(execution.jobId, {
            signal: it.signal,
          });
        } catch {
          resultOutcome = {
            ok: false,
            code: "retryable",
            error: "Network error",
          };
        }
        if (it.signal.aborted) {
          return ABORTED;
        }
        noticeConnection(it, execution.jobId, resultOutcome);
        if (
          it.modality === "image" &&
          !resultOutcome.ok &&
          resultOutcome.code === "prevented"
        ) {
          return settleExpired(it, execution);
        }

        const resultAction = resultLedgerAction(resultOutcome, {
          clientMinted,
        });

        if (resultAction.type === "commit" && resultOutcome.ok) {
          return commitResult(
            it,
            execution,
            resultOutcome.blob,
            resultOutcome.mock === true
          );
        }

        if (resultAction.type === "keep_pending") {
          await it.sleep(
            resultAction.retryAfterMs ?? nextPollDelayMs(resultAttempt)
          );
          resultAttempt += 1;
          if (it.signal.aborted) {
            return ABORTED;
          }
          continue; // the result again, not the status
        }

        if (resultAction.type === "fence_then_settle") {
          if (it.signal.aborted) {
            return ABORTED;
          }
          await it.onLedger({
            type: "transition",
            execution: {
              kind: "cancel",
              jobId: execution.jobId,
              context: execution.context,
            },
          });
          if (it.signal.aborted) {
            return ABORTED;
          }
          await it.onLedger({
            type: "settle",
            jobId: execution.jobId,
            context: execution.context,
            outcome: "aborted",
          });
          return ABORTED;
        }

        if (resultAction.type === "settle") {
          if (it.signal.aborted) {
            return ABORTED;
          }
          await it.onLedger({
            type: "settle",
            jobId: execution.jobId,
            context: execution.context,
            outcome: "aborted",
          });
          return ABORTED;
        }

        if (resultAction.type === "observe") {
          if (it.signal.aborted) {
            return ABORTED;
          }
          await it.onLedger({
            type: "observe",
            jobId: execution.jobId,
            context: execution.context,
            issue: resultAction.issue,
            execution,
          });
          return { kind: "done", outcome: "unresolved" };
        }
      }
    }

    if (action.type === "keep_pending") {
      if (statusOutcome.ok) {
        // Queued, running, or ready with its file still being saved: the
        // server rings when that changes.
        pollAttempt = 0;
        if (!(await waitForRing(it, execution.jobId, mark))) {
          return ABORTED;
        }
      } else if (action.retryAfterMs !== undefined) {
        await it.sleep(action.retryAfterMs);
      } else {
        await it.sleep(nextPollDelayMs(pollAttempt));
        pollAttempt += 1;
      }
      continue;
    }

    if (action.type === "settle") {
      const error =
        action.outcome === "failed" && statusOutcome.ok
          ? statusOutcome.status.error
          : undefined;
      await it.onLedger({
        type: "settle",
        jobId: execution.jobId,
        context: execution.context,
        outcome: action.outcome,
        ...(error === undefined ? {} : { error }),
      });
      return {
        kind: "done",
        outcome: action.outcome === "failed" ? "failed" : "aborted",
      };
    }

    if (action.type === "observe") {
      await it.onLedger({
        type: "observe",
        jobId: execution.jobId,
        context: execution.context,
        issue: action.issue,
        execution,
      });
      return { kind: "done", outcome: "unresolved" };
    }

    if (action.type === "fence_then_settle") {
      await it.onLedger({
        type: "transition",
        execution: {
          kind: "cancel",
          jobId: execution.jobId,
          context: execution.context,
        },
      });
      await it.onLedger({
        type: "settle",
        jobId: execution.jobId,
        context: execution.context,
        outcome: "aborted",
      });
      return ABORTED;
    }
  }
}

/**
 * Stores a ready job's result and appends its version. A blob refused for
 * its type or metadata ends on `result_invalid`: fetching it again returns
 * the same blob. A save that throws (the decode, the asset write or the
 * history append) ends on `result_unsaved`, which leaves the job to fetch
 * again, since the server still holds the result. Either way the run settles: a throw that escaped
 * here would leave the entry pending with nothing driving it.
 */
async function commitResult(
  it: Iteration,
  execution: ResumeTarget,
  blob: Blob,
  mock: boolean
): Promise<RunVideoIterationOutcome> {
  let failure: Extract<
    VideoLedgerAction,
    { type: "result_invalid" | "result_unsaved" }
  > | null = null;
  try {
    const committed = await commitMediaBlob(
      blob,
      it.modality,
      it.put,
      replacementResultMime(execution.context.gen)
    );
    if (it.signal.aborted) {
      return ABORTED;
    }
    if ("error" in committed) {
      failure = {
        type: "result_invalid",
        jobId: execution.jobId,
        context: execution.context,
        error: committed.error,
      };
    } else {
      await it.onLedger({
        type: "commit",
        jobId: execution.jobId,
        media: committed,
        mock,
      });
    }
  } catch (cause) {
    failure = {
      type: "result_unsaved",
      jobId: execution.jobId,
      context: execution.context,
      error:
        execution.context.gen?.modelRef === MESHY_T25_MODEL
          ? model3dDiagnosticMessage("model3d_filing")
          : saveFailureMessage(it.modality, cause),
    };
  }
  if (it.signal.aborted) {
    return ABORTED;
  }
  if (failure !== null) {
    await it.onLedger(failure);
    if (it.signal.aborted) {
      return ABORTED;
    }
    return { kind: "done", outcome: "unresolved" };
  }
  await it.onLedger({
    type: "settle",
    jobId: execution.jobId,
    context: execution.context,
    outcome: "ok",
  });
  return { kind: "done", outcome: "ok" };
}

/** Reports whether the run is waiting on the network after one request. */
function noticeConnection(
  it: Iteration,
  jobId: string,
  outcome: { ok: true } | { ok: false; code: string }
): void {
  it.notify({
    type: "connection",
    jobId,
    state: !outcome.ok && outcome.code === "retryable" ? "reconnecting" : "ok",
  });
}

/** Settles an image run whose job expired on the server after its submit. */
async function settleExpired(
  it: Iteration,
  execution: ResumeTarget
): Promise<RunVideoIterationOutcome> {
  await it.onLedger({
    type: "settle",
    jobId: execution.jobId,
    context: execution.context,
    outcome: "failed",
    error: IMAGE_RESULT_EXPIRED_ERROR,
  });
  return { kind: "done", outcome: "failed" };
}

/**
 * Sends DELETE until the server answers something other than "try again",
 * backing off between attempts with no cap, as status polling does. Null
 * when the run was stopped meanwhile.
 */
async function cancelUntilAnswered(
  it: Iteration,
  execution: CancelTarget
): Promise<Exclude<CancelLedgerAction, { type: "keep_pending" }> | null> {
  const clientMinted = isClientJobId(execution.jobId);
  let attempt = 0;
  while (true) {
    let cancelOutcome: Awaited<ReturnType<MediaJobAdapter["cancel"]>>;
    try {
      cancelOutcome = await it.adapter.cancel(execution.jobId, it.signal);
    } catch {
      cancelOutcome = {
        outcome: "retryable",
        error: "Network error during cancel",
      };
    }
    if (it.signal.aborted) {
      return null;
    }
    const action = cancelLedgerAction(cancelOutcome, execution.jobId, {
      clientMinted,
      context: execution.context,
    });
    if (action.type !== "keep_pending") {
      it.notify({ type: "connection", jobId: execution.jobId, state: "ok" });
      if (
        cancelOutcome.outcome === "abandoned" &&
        execution.context.gen?.modelRef === MESHY_T25_MODEL
      ) {
        it.notify({ type: "local_model_stop", jobId: execution.jobId });
      }
      return action;
    }
    it.notify({
      type: "connection",
      jobId: execution.jobId,
      state: "reconnecting",
    });
    await it.sleep(action.retryAfterMs ?? nextPollDelayMs(attempt));
    attempt += 1;
    if (it.signal.aborted) {
      return null;
    }
  }
}

/**
 * Sends DELETE and follows the cancel outcomes. With `failure`, nobody asked
 * to stop: a submit was refused in a way that proves nothing, so a cancel
 * that finds no result settles the run as failed with that reason.
 */
async function runCancel(
  it: Iteration,
  execution: CancelTarget,
  failure?: string
): Promise<RunVideoIterationOutcome> {
  const action = await cancelUntilAnswered(it, execution);
  if (action === null) {
    return ABORTED;
  }

  if (action.type === "transition") {
    if (it.signal.aborted) {
      return ABORTED;
    }
    await it.onLedger({ type: "transition", execution: action.execution });
    if (it.signal.aborted) {
      return ABORTED;
    }
    return pollUntilDone(
      it,
      action.execution.kind === "resume"
        ? action.execution
        : {
            kind: "resume",
            jobId: execution.jobId,
            context: execution.context,
          }
    );
  }

  if (action.type === "observe") {
    if (it.signal.aborted) {
      return ABORTED;
    }
    await it.onLedger({
      type: "observe",
      jobId: execution.jobId,
      context: execution.context,
      issue: action.issue,
      execution: action.execution,
    });
    return { kind: "done", outcome: "unresolved" };
  }

  if (it.signal.aborted) {
    return ABORTED;
  }
  const outcome = failure === undefined ? action.outcome : "failed";
  await it.onLedger({
    type: "settle",
    jobId: execution.jobId,
    context: execution.context,
    outcome,
    ...(failure === undefined ? {} : { error: failure }),
  });
  return {
    kind: "done",
    outcome: outcome === "failed" ? "failed" : "aborted",
  };
}

/** Settles a submit the server answered with something other than its id. */
async function refuseSubmit(
  it: Iteration,
  execution: SubmitTarget,
  refusal: Exclude<VideoSubmitResult, { ok: true }>
): Promise<RunVideoIterationOutcome> {
  if (refusal.code === "retryable") {
    if (refusal.reason === "catalog_unavailable") {
      it.notify({ type: "catalog_unavailable", jobId: execution.jobId });
    }
    return {
      kind: "retryable",
      execution,
      retryAfterMs: refusal.retryAfterMs,
    };
  }
  if (refusal.code === "rejected" && refusal.reason === "contract_changed") {
    it.notify({ type: "contract_changed", jobId: execution.jobId });
  }
  if (refusal.code === "prevented" || refusal.code === "rejected") {
    await it.onLedger({
      type: "settle",
      jobId: execution.jobId,
      context: execution.context,
      ...(refusal.code === "prevented"
        ? { outcome: "aborted" }
        : { outcome: "failed", error: refusal.error }),
    });
    return {
      kind: "done",
      outcome: refusal.code === "prevented" ? "aborted" : "failed",
    };
  }
  if (refusal.code === "store_inconsistent") {
    await it.onLedger({
      type: "observe",
      jobId: execution.jobId,
      context: execution.context,
      issue: "store_inconsistent",
      execution: {
        kind: "resume",
        jobId: execution.jobId,
        context: execution.context,
      },
    });
    return { kind: "done", outcome: "unresolved" };
  }
  // An http_error proves nothing: an earlier attempt with this id may have
  // reached the server and lost its reply. Only a typed rejected or prevented
  // proves no job exists, so the id is fenced before the run fails.
  const cancelTarget: CancelTarget = {
    kind: "cancel",
    jobId: execution.jobId,
    context: execution.context,
  };
  await it.onLedger({ type: "transition", execution: cancelTarget });
  if (it.signal.aborted) {
    return ABORTED;
  }
  return runCancel(it, cancelTarget, refusal.error);
}

async function runSubmit(
  it: Iteration,
  original: SubmitTarget
): Promise<RunVideoIterationOutcome> {
  let planned = original;
  if (planned.input.version !== 2) {
    const legacy = planned.input;
    const projection = $modelCatalog
      .get()
      .models.find((model) => model.id === legacy.model)?.operationProjection;
    if (projection) {
      const known = await it.adapter.status(planned.jobId, it.signal);
      if (known.ok) {
        const resume: ResumeTarget = {
          kind: "resume",
          jobId: planned.jobId,
          context: planned.context,
        };
        await it.onLedger({ type: "transition", execution: resume });
        return pollUntilDone(it, resume);
      }
      if (known.code === "retryable") {
        return {
          kind: "retryable",
          execution: planned,
          retryAfterMs: known.retryAfterMs,
        };
      }
      if (known.code !== "missing") {
        return pollUntilDone(it, {
          kind: "resume",
          jobId: planned.jobId,
          context: planned.context,
        });
      }
      const alphaByAssetId = new Map<string, boolean>();
      const sources =
        "sources" in legacy
          ? legacy.sources
          : legacy.source
            ? [legacy.source]
            : [];
      const needsAlpha = projection.operations.some((operation) =>
        Object.values(operation.constraints).some(
          (constraint) =>
            "provider" in constraint &&
            [constraint.provider, constraint.host, constraint.application].some(
              (scope) =>
                scope !== undefined &&
                "alpha" in scope &&
                scope.alpha === "forbidden"
            )
        )
      );
      if (needsAlpha) {
        for (const ref of sources) {
          if (alphaByAssetId.has(ref.assetId)) {
            continue;
          }
          try {
            const blob = await it.resolveSource(ref);
            if (blob) {
              alphaByAssetId.set(
                ref.assetId,
                readImageAlpha(
                  new Uint8Array(await blob.arrayBuffer()),
                  ref.mime
                )
              );
            }
          } catch {
            /* Unreadable required facts remain blocked during migration. */
          }
        }
      }
      // A 3D model run has only the contract submit: `readModelBatch` turns
      // any other saved input into a cancel, so none reaches this branch.
      const migrated =
        it.modality === "model" || it.modality === "audio"
          ? ({
              ok: false,
              error:
                "legacy_input_unrepresentable: A 3D model job has no legacy submit.",
            } as const)
          : migratePersistedOperationSubmit(
              legacy,
              it.modality,
              projection,
              llmMockEnabled(),
              alphaByAssetId
            );
      if (!migrated.ok) {
        const cancel: CancelTarget = {
          kind: "cancel",
          jobId: planned.jobId,
          context: planned.context,
        };
        await it.onLedger({ type: "transition", execution: cancel });
        return runCancel(it, cancel, migrated.error);
      }
      planned = { ...planned, input: migrated.input };
      await it.onLedger({ type: "transition", execution: planned });
      if (it.signal.aborted) {
        return ABORTED;
      }
    }
  }
  const transport = await toSubmitTransportInput(
    planned.input,
    it.resolveSource
  );
  if (it.signal.aborted) {
    return ABORTED;
  }
  if (transport === null) {
    const cancelTarget: CancelTarget = {
      kind: "cancel",
      jobId: planned.jobId,
      context: planned.context,
    };
    await it.onLedger({ type: "transition", execution: cancelTarget });
    if (it.signal.aborted) {
      return ABORTED;
    }
    return runCancel(
      it,
      cancelTarget,
      original.input.version !== 2 && planned.input.version === 2
        ? "legacy_input_unrepresentable: A saved media asset is unavailable."
        : undefined
    );
  }

  // An image version records its own run's start: the first submit time,
  // saved with the entry before that submit leaves. A resend keeps it.
  let execution = planned;
  if (it.modality === "image" && planned.context.startedAt === undefined) {
    execution = {
      ...planned,
      context: { ...planned.context, startedAt: it.now() },
    };
    await it.onLedger({ type: "transition", execution });
    if (it.signal.aborted) {
      return ABORTED;
    }
  }

  // Resent with the same id after a transport or server failure, or while
  // an image waits for a free slot: a second submit of one id is never a
  // second paid call (I1).
  let resends = 0;
  let capacitySince: number | null = null;
  let capacityWaits = 0;
  while (true) {
    let submitOutcome: VideoSubmitResult;
    try {
      submitOutcome = await it.adapter.submit(
        execution.jobId,
        transport,
        it.signal
      );
    } catch (cause) {
      submitOutcome = {
        ok: false,
        code: "retryable",
        reason: "transport",
        error:
          cause instanceof Error
            ? cause.message
            : "Network error during submit",
      };
    }
    if (it.signal.aborted) {
      return ABORTED;
    }

    if (
      !submitOutcome.ok &&
      submitOutcome.code === "retryable" &&
      (submitOutcome.reason === "transport" ||
        submitOutcome.reason === "server")
    ) {
      if (resends >= MAX_SUBMIT_RESENDS) {
        return {
          kind: "retryable",
          execution,
          retryAfterMs: submitOutcome.retryAfterMs,
        };
      }
      it.notify({
        type: "connection",
        jobId: execution.jobId,
        state: "reconnecting",
      });
      await it.sleep(nextPollDelayMs(resends));
      resends += 1;
      if (it.signal.aborted) {
        return ABORTED;
      }
      continue;
    }

    if (
      it.modality === "image" &&
      !submitOutcome.ok &&
      submitOutcome.code === "retryable" &&
      submitOutcome.reason === "capacity"
    ) {
      capacitySince ??= it.now();
      const waited = it.now() - capacitySince;
      if (waited < IMAGE_CAPACITY_WAIT_MS) {
        it.notify({
          type: "connection",
          jobId: execution.jobId,
          state: "waiting_for_slot",
        });
        await it.sleep(
          Math.min(
            submitOutcome.retryAfterMs ?? nextPollDelayMs(capacityWaits),
            IMAGE_CAPACITY_WAIT_MS - waited
          )
        );
        capacityWaits += 1;
        resends = 0;
        if (it.signal.aborted) {
          return ABORTED;
        }
        continue;
      }
    }

    it.notify({ type: "connection", jobId: execution.jobId, state: "ok" });
    if (!submitOutcome.ok) {
      return refuseSubmit(it, execution, submitOutcome);
    }

    const resumeTarget: ResumeTarget = {
      kind: "resume",
      jobId: execution.jobId,
      context: execution.context,
    };
    await it.onLedger({ type: "transition", execution: resumeTarget });
    return pollUntilDone(it, resumeTarget);
  }
}

/**
 * Drives one persisted media job, image or video, through submit, poll, or
 * cancel. Every ledger transition goes through `onLedger` before the request
 * it guards leaves.
 */
export async function runMediaJobIteration({
  modality,
  adapter,
  execution,
  get,
  put,
  signal,
  onLedger,
  onNotice,
  sleep = (ms) => abortableSleep(ms, signal),
  now = Date.now,
}: RunMediaJobIterationArgs): Promise<RunVideoIterationOutcome> {
  if (signal.aborted) {
    return ABORTED;
  }
  const it: Iteration = {
    modality,
    adapter,
    // A read that fails counts as a missing source, as one that finds
    // nothing does: the submit takes its cancel path.
    resolveSource: async (ref) => {
      try {
        return (await get(ref.assetId)) ?? null;
      } catch {
        return null;
      }
    },
    put,
    signal,
    onLedger,
    notify: onNotice ?? (() => undefined),
    sleep,
    now,
  };
  if (execution.kind === "cancel") {
    return runCancel(it, execution);
  }
  if (execution.kind === "submit") {
    return runSubmit(it, execution);
  }
  return pollUntilDone(it, execution);
}

export { ABORTED_ERROR };
