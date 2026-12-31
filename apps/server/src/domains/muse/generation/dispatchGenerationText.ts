import type { GenerationMutation } from "@splayflo/sync";
import { checkAccess } from "@/core/auth/checkAccess";
import type { ProviderId } from "@/core/llm/provider";
import type { LlmProvider, TextRequest } from "@/core/llm/types";
import { logEvent } from "@/core/logEvent";
import type { UsageStore } from "@/core/usage/createUsageStore";
import { textUsageRecord } from "@/core/usage/textUsageRecord";
import type { UsageStatus } from "@/core/usage/types";
import { announceGenerationBatch } from "./announceGenerationBatch";
import {
  GENERATION_TEXT_WIDTH,
  type GenerationTextOutcome,
  type GenerationTextWorker,
} from "./createGenerationTextWorker";
import {
  type GenerationDispatchDeps,
  projectGenerationRun,
} from "./dispatchGenerationRun";
import { targetOfBatch } from "./readGenerationBatchView";
import { readGenerationTarget } from "./readGenerationTarget";
import { rehydrateGenerationRecipe } from "./rehydrateGenerationRecipe";
import type { GenerationOwner } from "./types";

const TERMINAL_WRITE_RETRY_MS = 1000;

export type TextDispatchDeps = {
  textWorker: GenerationTextWorker;
  usage: UsageStore;
  textProvider: (id: ProviderId) => Pick<LlmProvider, "streamText">;
  isSchedulerRunning?: () => boolean;
};
type TextClaim =
  | { started: false }
  | {
      started: true;
      providerId: ProviderId;
      request: TextRequest;
      usage: (
        status: UsageStatus,
        done?: GenerationTextOutcome["done"]
      ) => void;
    };

/** Only a committed claim can start the provider. Usage follows that same
 * execution ID from the claim to the terminal result transaction. */
export async function dispatchGenerationText(
  deps: GenerationDispatchDeps & TextDispatchDeps,
  owner: GenerationOwner,
  runId: string
): Promise<boolean> {
  const { store, sync } = deps;
  if (sync.generation?.mode !== "server") {
    return false;
  }
  const run = store.getRun(owner, runId);
  if (run?.kind !== "text" || run.execution !== "waiting") {
    return false;
  }
  const { batchId } = run;
  const batch = store.getBatch(owner, batchId);
  const target = batch && targetOfBatch(batch);
  if (
    !(batch && target) ||
    batch.acceptedStoreId !== sync.storeId ||
    batch.stopRequestedAt !== null
  ) {
    return false;
  }
  const restored = await rehydrateGenerationRecipe({
    version: run.recipeVersion,
    recipe: run.recipe,
    provenance: run.acceptedProvenance,
    mock: run.mock,
    media: deps.media,
    personId: owner.personId,
  });
  const registry = restored ? await deps.registryFor() : null;
  const apply = (write: (mutation: GenerationMutation) => TextClaim | null) => {
    const { value, events } = sync.core.mutateGeneration(owner.personId, write);
    for (const event of events) {
      deps.announce(event);
    }
    return value;
  };
  const recipe = restored?.accepted;
  const request =
    recipe?.encoded.kind === "sdk-text" ? recipe.encoded.request : null;
  const claim = apply((mutation) => {
    const current = store.getBatch(owner, batchId);
    if (
      deps.isSchedulerRunning?.() === false ||
      current?.status !== "accepted" ||
      current.acceptedStoreId !== mutation.storeId ||
      current.stopRequestedAt !== null ||
      (current.phase !== "queued" && current.phase !== "running") ||
      store.getActiveBatchId(owner, target) !== batchId ||
      store.getRun(owner, runId)?.execution !== "waiting" ||
      store.runningTextCount(owner, batchId) >= GENERATION_TEXT_WIDTH
    ) {
      return null;
    }
    const fail = (diagnostic: string, blocked = false) => {
      store.settleTextExecution(
        owner,
        runId,
        "waiting",
        "failed",
        diagnostic,
        blocked
      );
      projectGenerationRun(deps, owner, target, mutation);
      return { started: false } satisfies { started: false };
    };
    if (!(restored && recipe && request)) {
      return fail("recipe_unreadable", true);
    }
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
      return fail("access_refused");
    }
    const { modelRef, operationId, contract, mock } = recipe.manifest;
    const host = deps.resolveHost(modelRef, mock);
    if (
      !host.ok ||
      host.provider !== restored.provider ||
      host.modelId !== restored.model
    ) {
      return fail("host_unavailable");
    }
    const operation = registry?.lookup(modelRef, operationId);
    if (
      operation?.approval.state !== "approved" ||
      operation.revision !== contract.revision ||
      operation.fingerprint !== contract.fingerprint
    ) {
      return fail("contract_changed");
    }
    const bound = readGenerationTarget(mutation, target);
    if (!bound.ok) {
      return fail(bound.reason);
    }
    const startedAt = deps.now();
    if (!store.claimDispatch(owner, runId, deps.bootToken, startedAt)) {
      return null;
    }
    const providerId = restored.provider;
    const usage = (
      status: UsageStatus,
      done?: GenerationTextOutcome["done"]
    ) => {
      const endedAt = deps.now();
      const row = textUsageRecord({
        person,
        origin: null,
        kind: "stream",
        model: restored.model,
        host: providerId,
        status: "ok",
        startedAt,
        endedAt,
        usage: done?.usage,
        cost: done?.cost,
      });
      deps.usage.upsertJob({
        ...row,
        jobId: runId,
        app: "muse",
        status,
        durationMs: status === "running" ? null : row.durationMs,
      });
    };
    usage("running");
    projectGenerationRun(deps, owner, target, mutation);
    return { started: true, usage, providerId, request };
  });
  if (!claim) {
    return false;
  }
  announceGenerationBatch(deps, owner, batchId);
  if (!claim.started) {
    return true;
  }

  const persistOutcome = async (outcome: GenerationTextOutcome) => {
    const settle = (mutation: GenerationMutation) => {
      const current = store.getBatch(owner, batchId);
      const claimed = store.getRun(owner, runId);
      if (
        !current ||
        claimed?.bootToken !== deps.bootToken ||
        (claimed.execution !== "executing" &&
          !(
            claimed.execution === "canceled" && current.stopRequestedAt !== null
          ))
      ) {
        return false;
      }
      const stopped =
        current.stopRequestedAt !== null || outcome.execution === "canceled";
      if (stopped) {
        store.settleTextExecution(
          owner,
          runId,
          "executing",
          "canceled",
          "stopped"
        );
        claim.usage("cancelled", outcome.done);
      } else if (outcome.execution === "succeeded") {
        if (
          !store.stageResult(owner, runId, {
            kind: "text",
            text: outcome.done.text,
          })
        ) {
          throw new Error("Claimed text result could not be staged");
        }
        claim.usage("ok", outcome.done);
      } else {
        store.settleTextExecution(
          owner,
          runId,
          "executing",
          outcome.execution,
          outcome.diagnostic
        );
        claim.usage(
          outcome.execution === "result_unknown" ? "unknown" : "failed",
          outcome.done
        );
      }
      projectGenerationRun(deps, owner, target, mutation);
      return true;
    };
    // Keep the provider's one terminal outcome with this task until its
    // transaction commits. Each attempt rereads the claim and the Stop fence.
    const persist = () => sync.core.mutateGeneration(owner.personId, settle);
    let committed: ReturnType<typeof persist> | undefined;
    let reportedFailure = false;
    do {
      try {
        committed = persist();
      } catch {
        if (!reportedFailure) {
          reportedFailure = true;
          logEvent("ERROR", `generation text settlement interrupted ${runId}`);
        }
        if (deps.isSchedulerRunning?.() === false) {
          return false;
        }
        await Bun.sleep(TERMINAL_WRITE_RETRY_MS);
      }
    } while (!committed && deps.isSchedulerRunning?.() !== false);
    if (committed?.value) {
      for (const event of committed.events) {
        deps.announce(event);
      }
      announceGenerationBatch(deps, owner, batchId);
    }
    return true;
  };

  let provider: ReturnType<TextDispatchDeps["textProvider"]>;
  try {
    provider = deps.textProvider(claim.providerId);
  } catch {
    return persistOutcome({
      execution: "result_unknown",
      diagnostic: "interrupted",
    });
  }
  return deps.textWorker.run(
    {
      personId: owner.personId,
      batchId,
      runId,
      provider,
      request: claim.request,
    },
    persistOutcome
  );
}
