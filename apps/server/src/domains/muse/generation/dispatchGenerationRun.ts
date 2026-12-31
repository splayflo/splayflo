import type { GenerationMutation } from "@splayflo/sync";
import type { GenerationTarget, JobModality } from "@splayflo/wire";
import { GENERATION_OUTBOX_CAPABILITY } from "@splayflo/wire";
import { checkAccess } from "@/core/auth/checkAccess";
import { sunoAudioCanRun } from "@/core/llm/adapters/kie/sunoAudioOrigins";
import type { GenerationVideoDispatch } from "@/domains/muse/service/createVideoJobService";
import { TERMINAL_ROW_TTL_MS } from "@/domains/muse/store/constants";
import { casDispatchGenerationMedia } from "@/domains/muse/store/sql/casDispatchVideoJob";
import { casRecordUpstreamJobId } from "@/domains/muse/store/sql/casRecordUpstreamJobId";
import { casTerminalVideoJob } from "@/domains/muse/store/sql/casTerminalVideoJob";
import { readJobIntent } from "@/domains/muse/store/sql/readJobIntent";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import { releaseGenerationMediaPreparation } from "@/domains/muse/store/sql/releaseGenerationMediaPreparation";
import {
  GENERATION_PREPARATION_TOKEN_PREFIX,
  reserveGenerationMediaPreparation,
} from "@/domains/muse/store/sql/reserveGenerationMediaPreparation";
import type { GenerationAdmissionDeps } from "./acceptGenerationBatch";
import { targetOfBatch } from "./readGenerationBatchView";
import { readGenerationTarget } from "./readGenerationTarget";
import { rehydrateGenerationRecipe } from "./rehydrateGenerationRecipe";
import type { GenerationOwner } from "./types";

export const GENERATION_MEDIA_WIDTH = 2;
const LOST_PAIR = Symbol("generation media claim rolled back");

export type GenerationDispatchDeps = Omit<GenerationAdmissionDeps, "wake"> & {
  bootToken: string;
  mediaWorker: GenerationVideoDispatch;
  limits: Record<JobModality, number>;
  holdMs: number;
  ttlMs?: number;
};

export function projectGenerationRun(
  deps: Pick<GenerationDispatchDeps, "project">,
  owner: GenerationOwner,
  target: GenerationTarget,
  mutation: GenerationMutation
) {
  mutation.writeProjection(
    target,
    deps.project({
      ...target,
      personId: owner.personId,
      observed: mutation.readNode(target.canvasId, target.nodeId)?.data
        ?.generation,
    })
  );
}

/** Only the winning paired claim can reach a provider port. Retained inputs
 * and registry lookup are prepared outside the synchronous transaction. */
export async function dispatchGenerationRun(
  deps: GenerationDispatchDeps,
  owner: GenerationOwner,
  runId: string
): Promise<boolean> {
  const { store, sync, sqlite } = deps;
  if (sync.generation?.mode !== "server") {
    return false;
  }
  const run = store.getRun(owner, runId);
  if (
    !run ||
    run.execution !== "waiting" ||
    run.kind === null ||
    run.kind === "text"
  ) {
    return false;
  }
  const batch = store.getBatch(owner, run.batchId);
  const target = batch && targetOfBatch(batch);
  if (
    !(batch && target) ||
    batch.acceptedStoreId !== sync.storeId ||
    batch.stopRequestedAt !== null
  ) {
    return false;
  }
  const modality = run.kind;
  const restored = await rehydrateGenerationRecipe({
    version: run.recipeVersion,
    recipe: run.recipe,
    provenance: run.acceptedProvenance,
    mock: run.mock,
    media: deps.media,
    personId: owner.personId,
  });
  const registry = await deps.registryFor();

  const apply = (write: (mutation: GenerationMutation) => boolean): boolean => {
    const { value, events } = sync.core.mutateGeneration(owner.personId, write);
    for (const event of events) {
      deps.announce(event);
    }
    return value;
  };
  const waiting = (mutation: GenerationMutation) => {
    const current = store.getBatch(owner, run.batchId);
    return (
      current?.status === "accepted" &&
      (current.phase === "queued" || current.phase === "running") &&
      current.stopRequestedAt === null &&
      current.acceptedStoreId === mutation.storeId &&
      store.getRun(owner, runId)?.execution === "waiting" &&
      store.getActiveBatchId(owner, target) === run.batchId
    );
  };
  const block = (
    mutation: GenerationMutation,
    diagnostic: string,
    attention = false,
    jobError = diagnostic
  ) => {
    if (
      !store.settleMediaExecution(
        owner,
        runId,
        "waiting",
        "failed",
        diagnostic,
        attention
      )
    ) {
      return;
    }
    casTerminalVideoJob(sqlite, {
      jobId: runId,
      status: "failed",
      from: ["queued"],
      error: jobError,
      retainHold: false,
      now: deps.now(),
      ttlMs: deps.ttlMs ?? TERMINAL_ROW_TTL_MS,
    });
    projectGenerationRun(deps, owner, target, mutation);
  };
  if (!restored) {
    return apply((mutation) => {
      if (waiting(mutation)) {
        block(mutation, "recipe_unreadable", true);
        return true;
      }
      return false;
    });
  }
  const { provider, model, accepted } = restored;
  const { modelRef, operationId, contract, mock } = accepted.manifest;
  let currentOperation = registry.lookup(modelRef, operationId);
  let settled = false;
  let preparationToken: string | undefined;
  const dispatchRefusal = (mutation: GenerationMutation): string | null => {
    const person = deps.readOwner(owner.personId);
    if (
      !(
        person &&
        checkAccess(person, {
          kind: "generate",
          mock: run.recipe?.requestedMock === true,
        })
      )
    ) {
      return "access_refused";
    }
    if (
      accepted.encoded.kind === "kie-suno-audio-json" &&
      (sync.generation?.minimumOutboxCapability !==
        GENERATION_OUTBOX_CAPABILITY ||
        run.recipe?.requestedMock !== mock ||
        !sunoAudioCanRun(modelRef, mock) ||
        store.listRuns(owner, run.batchId).length !== 1)
    ) {
      return "host_unavailable";
    }
    const host = deps.resolveHost(modelRef, mock);
    if (!host.ok || host.provider !== provider || host.modelId !== model) {
      return "host_unavailable";
    }
    if (
      currentOperation?.approval.state !== "approved" ||
      currentOperation.revision !== contract.revision ||
      currentOperation.fingerprint !== contract.fingerprint
    ) {
      return "contract_changed";
    }
    const bound = readGenerationTarget(mutation, target);
    return bound.ok ? null : bound.reason;
  };
  const canProceed = (mutation: GenerationMutation): boolean => {
    if (!waiting(mutation)) {
      return false;
    }
    const refusal = dispatchRefusal(mutation);
    if (refusal !== null) {
      block(mutation, refusal);
      settled = true;
      return false;
    }
    return true;
  };
  const reservationMatches = (mutation: GenerationMutation): boolean => {
    const row = readVideoJob(sqlite, runId);
    if (
      row?.status !== "queued" ||
      row.provider !== provider ||
      row.model !== model ||
      row.modality !== modality ||
      row.ownerId !== owner.personId ||
      row.upstreamJobId !== null ||
      row.dispatchedAt !== null ||
      (preparationToken === undefined
        ? row.capacityHeldUntil !== 0
        : row.bootToken !== preparationToken) ||
      readJobIntent(sqlite, runId)?.state !== "claimed"
    ) {
      block(mutation, "media_reservation_inconsistent", true);
      settled = true;
      return false;
    }
    return true;
  };
  const dispatch = () =>
    deps.mediaWorker.dispatchGeneration({
      jobId: runId,
      modality,
      provider,
      accepted,
      hooks: {
        async refreshApproval() {
          currentOperation = (await deps.registryFor()).lookup(
            modelRef,
            operationId
          );
        },
        canPrepare: () => {
          if (modality !== "image" && modality !== "video") {
            return false;
          }
          const token = `${GENERATION_PREPARATION_TOKEN_PREFIX}${deps.bootToken}`;
          const reserved = apply((mutation) => {
            if (!(canProceed(mutation) && reservationMatches(mutation))) {
              return false;
            }
            const now = deps.now();
            return reserveGenerationMediaPreparation(sqlite, {
              jobId: runId,
              ownerId: owner.personId,
              model,
              modality,
              token,
              now,
              holdUntil: now + deps.holdMs,
              limit: deps.limits[modality],
            });
          });
          if (reserved) {
            preparationToken = token;
          }
          return reserved;
        },
        failPreparation(error) {
          settled = apply((mutation) => {
            if (!waiting(mutation)) {
              return false;
            }
            block(mutation, "provider_preparation_failed", false, error);
            return true;
          });
        },
        claim() {
          try {
            return apply((mutation) => {
              if (
                !canProceed(mutation) ||
                store.runningMediaCount(owner, run.batchId) >=
                  GENERATION_MEDIA_WIDTH
              ) {
                return false;
              }
              if (!reservationMatches(mutation)) {
                return false;
              }
              const now = deps.now();
              if (
                !casDispatchGenerationMedia(sqlite, {
                  jobId: runId,
                  ownerId: owner.personId,
                  provider,
                  model,
                  modality,
                  now,
                  bootToken: deps.bootToken,
                  preparationToken,
                  limit: deps.limits[modality],
                  holdMs: deps.holdMs,
                })
              ) {
                return false;
              }
              if (!store.claimDispatch(owner, runId, deps.bootToken, now)) {
                throw LOST_PAIR;
              }
              projectGenerationRun(deps, owner, target, mutation);
              return true;
            });
          } catch (cause) {
            if (cause === LOST_PAIR) {
              return false;
            }
            throw cause;
          }
        },
        recordUpstream(upstreamJobId) {
          try {
            return apply((mutation) => {
              if (
                !casRecordUpstreamJobId(
                  sqlite,
                  runId,
                  upstreamJobId,
                  deps.now()
                )
              ) {
                return false;
              }
              if (!store.recordProviderJob(owner, runId, upstreamJobId)) {
                throw LOST_PAIR;
              }
              projectGenerationRun(deps, owner, target, mutation);
              return true;
            });
          } catch (cause) {
            if (cause === LOST_PAIR) {
              return false;
            }
            throw cause;
          }
        },
      },
    });
  try {
    return (await dispatch()) || settled;
  } finally {
    if (preparationToken !== undefined) {
      releaseGenerationMediaPreparation(sqlite, runId, preparationToken);
    }
  }
}
