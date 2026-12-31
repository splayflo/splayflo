import type { Database } from "bun:sqlite";
import type { ContractRegistry } from "@splayflo/models";
import {
  MESHY_T25_MODEL,
  MESHY_T25_OPERATION,
} from "@splayflo/models/contracts/models/fal/meshyT25";
import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import type { GenerationProjectionSource, SyncEvent } from "@splayflo/sync";
import {
  digestGenerationPut,
  GENERATION_OUTBOX_CAPABILITY,
  type GenerationAck,
  type GenerationDiagnostic,
  type GenerationEvent,
  type GenerationPut,
  type GenerationTarget,
  isGenerationDiagnostic,
  isReplaceGenerationChild,
  MODEL3D_CREATION_REVISION,
  SUNO_AUDIO_CAPABILITY,
} from "@splayflo/wire";
import { checkAccess } from "@/core/auth/checkAccess";
import type { Person } from "@/core/auth/types";
import { sunoAudioCanRun } from "@/core/llm/adapters/kie/sunoAudioOrigins";
import { selectAction } from "@/core/llm/contracts/museActionPolicy";
import type { GenerationMediaStore } from "@/domains/muse/media/types";
import type { ResolvedVideoHost } from "@/domains/muse/service/resolveVideoHost";
import { reserveGenerationVideoJob } from "@/domains/muse/store/sql/claimVideoJob";
import type { SyncDeps } from "@/domains/muse/sync/types";
import { announceGenerationBatch } from "./announceGenerationBatch";
import { buildGenerationRecipe } from "./buildGenerationRecipe";
import type { createGenerationStore } from "./createGenerationStore";
import { readGenerationBatchView } from "./readGenerationBatchView";
import {
  readGenerationInputs,
  withGenerationInputPins,
} from "./readGenerationInputs";
import { readGenerationTarget } from "./readGenerationTarget";
import { isSegmentImageManifest } from "./segmentImage/isSegmentImageManifest";
import type {
  GenerationAssetPin,
  GenerationBatchInput,
  GenerationOwner,
  GenerationRefusalReceipt,
} from "./types";

export type GenerationAdmissionDeps = {
  sqlite: Database;
  store: ReturnType<typeof createGenerationStore>;
  media: GenerationMediaStore;
  sync: SyncDeps;
  project: GenerationProjectionSource;
  readOwner: (personId: string) => Person | null;
  registryFor: () => Promise<ContractRegistry>;
  resolveHost: (modelRef: string, mock: boolean) => ResolvedVideoHost;
  now: () => number;
  announce: (event: SyncEvent) => void;
  announceGeneration?: (personId: string, event: GenerationEvent) => void;
  wake?: () => void;
};

type Reply = {
  status: number;
  body: GenerationAck | { code: string };
  diagnostic?: GenerationDiagnostic;
};

function refusalDiagnostic(receipt: GenerationRefusalReceipt | null) {
  return receipt?.reason === "invalid_submission" &&
    isGenerationDiagnostic(receipt.diagnostic)
    ? receipt.diagnostic
    : undefined;
}
type Refusal = Exclude<GenerationRefusalReceipt["reason"], "node_busy">;
type AdmittedRun = Extract<
  Awaited<ReturnType<typeof buildGenerationRecipe>>,
  { ok: true }
>["run"];

export function lookupGenerationBatch(
  deps: Pick<GenerationAdmissionDeps, "store">,
  owner: GenerationOwner,
  batchId: string
): Reply | undefined {
  const batch = deps.store.getBatch(owner, batchId);
  if (batch) {
    return {
      status: 200,
      body: readGenerationBatchView(deps.store, owner, batch, true),
      diagnostic: refusalDiagnostic(batch.refusalReceipt),
    };
  }
  if (deps.store.hasBatch(batchId)) {
    return { status: 404, body: { code: "missing" } };
  }
}

/** Inspect outside SQLite, then recheck identity, authorization, node and
 * history under one immediate transaction while all input hashes are locked. */
export async function acceptGenerationBatch(
  deps: GenerationAdmissionDeps,
  owner: GenerationOwner,
  command: GenerationPut,
  model3dRevision?: string | null,
  sunoCapability?: string | null,
  authorizeCommit?: () => boolean
): Promise<Reply> {
  const { store, sync, media } = deps;
  if (owner.world !== sync.world) {
    return { status: 409, body: { code: "world_mismatch" } };
  }
  const known = lookupGenerationBatch(deps, owner, command.batchId);
  if (known) {
    return known;
  }
  if (command.firstAttemptStoreId !== sync.storeId) {
    return { status: 409, body: { code: "store_reset" } };
  }
  const hasSuno = command.children.some(({ submission }) =>
    isSunoAudioModelRef(submission.modelRef)
  );
  const supportsSuno =
    sync.generation?.mode === "server" &&
    sync.generation.minimumOutboxCapability === GENERATION_OUTBOX_CAPABILITY &&
    sunoCapability === SUNO_AUDIO_CAPABILITY;
  if (hasSuno && !supportsSuno) {
    return { status: 426, body: { code: "client_upgrade_required" } };
  }
  const target: GenerationTarget = {
    canvasId: command.canvasId,
    nodeId: command.nodeId,
    incarnation: command.incarnation,
    kind: command.kind,
  };
  const input: GenerationBatchInput = {
    ...owner,
    batchId: command.batchId,
    target,
    digest: await digestGenerationPut(command),
    schemaVersion: command.version,
    protocol: command.version,
    startedAt: command.startedAt,
    timeZone: command.timeZone,
  };
  const boundBeforeInspection = sync.core.mutateGeneration(
    owner.personId,
    (mutation) => readGenerationTarget(mutation, target)
  ).value;
  const segmentImage =
    boundBeforeInspection.ok &&
    boundBeforeInspection.node.type === "segmentImage";
  const [soleChild] = command.children;
  const invalidSegmentImage =
    segmentImage &&
    !(
      sync.generation?.mode === "server" &&
      soleChild &&
      command.children.length === 1 &&
      isSegmentImageManifest(soleChild.submission) &&
      Object.keys(soleChild.assets).length === 1 &&
      Object.hasOwn(soleChild.assets, "0") &&
      soleChild.originals.length === 0 &&
      (soleChild.requirements.outputMime === undefined ||
        soleChild.requirements.outputMime === "image/png")
    );
  const person = deps.readOwner(owner.personId);
  const registry = await deps.registryFor();
  const runs: AdmittedRun[] = [];
  const pins: GenerationAssetPin[] = [];
  const needsRevision =
    target.kind === "model" &&
    registry.lookup(MESHY_T25_MODEL, MESHY_T25_OPERATION)?.approval.state ===
      "approved" &&
    model3dRevision !== String(MODEL3D_CREATION_REVISION);
  const invalidSuno =
    hasSuno && (target.kind !== "audio" || command.children.length !== 1);
  let preflight: Refusal | null =
    needsRevision || invalidSuno || invalidSegmentImage
      ? "invalid_submission"
      : null;
  let diagnostic: GenerationDiagnostic | undefined = needsRevision
    ? "model3d_client_update"
    : undefined;
  for (const child of preflight === null ? command.children : []) {
    if (!sunoAudioCanRun(child.submission.modelRef, child.submission.mock)) {
      preflight = "access_refused";
      break;
    }
    if (
      hasSuno &&
      (Object.keys(child.assets).length > 0 ||
        child.originals.length > 0 ||
        child.requirements.outputMime !== undefined)
    ) {
      preflight = "invalid_submission";
      break;
    }
    if (target.kind === "text" && child.submission.conversation) {
      preflight = "invalid_submission";
      break;
    }
    if (
      !(
        person &&
        checkAccess(person, { kind: "generate", mock: child.submission.mock })
      )
    ) {
      preflight = "access_refused";
      break;
    }
    const host = deps.resolveHost(
      child.submission.modelRef,
      child.submission.mock
    );
    if (
      !host.ok ||
      (hasSuno && !child.submission.mock && host.provider === "mock")
    ) {
      preflight = "access_refused";
      break;
    }
    const checked = await readGenerationInputs(
      media,
      owner.personId,
      child,
      segmentImage
    );
    if (!checked.ok) {
      preflight = "invalid_submission";
      diagnostic = "diagnostic" in checked ? checked.diagnostic : undefined;
      break;
    }
    const admitted = await buildGenerationRecipe({
      registry,
      person,
      child,
      inputs: checked,
      provider: host.provider,
      model: host.modelId,
      hostAvailable: host.ok,
    });
    if (!admitted.ok) {
      preflight =
        admitted.reason === "contract_changed"
          ? "contract_changed"
          : "invalid_submission";
      diagnostic = "diagnostic" in admitted ? admitted.diagnostic : undefined;
      break;
    }
    if (segmentImage && !isSegmentImageManifest(admitted.run.recipe.manifest)) {
      preflight = "invalid_submission";
      break;
    }
    runs.push(admitted.run);
    pins.push(...checked.pins);
  }
  const currentRegistry =
    preflight === null ? await deps.registryFor() : registry;

  function commit(failure: Refusal | null) {
    return sync.core.mutateGeneration(owner.personId, (mutation): Reply => {
      if (authorizeCommit && !authorizeCommit()) {
        return { status: 403, body: { code: "access_refused" } };
      }
      const replay = lookupGenerationBatch(deps, owner, command.batchId);
      if (replay) {
        return replay;
      }
      if (mutation.storeId !== command.firstAttemptStoreId) {
        return { status: 409, body: { code: "store_reset" } };
      }
      const currentOwner = deps.readOwner(owner.personId);
      if (!store.ownerExists(owner.personId)) {
        return { status: 403, body: { code: "access_refused" } };
      }
      const reply = (created: boolean): Reply => {
        const batch = store.getBatch(owner, input.batchId);
        if (!batch) {
          throw new Error("Generation did not commit its receipt");
        }
        const reason = batch.refusalReceipt?.reason;
        const body = readGenerationBatchView(store, owner, batch, false);
        const status = created
          ? 202
          : reason === "access_refused"
            ? 403
            : reason === "contract_changed" || reason === "invalid_submission"
              ? 422
              : 409;
        return {
          status,
          body,
          diagnostic: refusalDiagnostic(batch.refusalReceipt),
        };
      };
      const refuse = (reason: Refusal, detail?: GenerationDiagnostic) => {
        store.refuse(input, reason, detail);
        return reply(false);
      };
      if (
        !currentOwner ||
        command.children.some(
          ({ submission }) =>
            !checkAccess(currentOwner, {
              kind: "generate",
              mock: submission.mock,
            })
        )
      ) {
        return refuse("access_refused");
      }
      const bound = readGenerationTarget(mutation, target);
      if (!bound.ok) {
        return refuse(bound.reason);
      }
      if ((bound.node.type === "segmentImage") !== segmentImage) {
        return refuse("target_changed");
      }
      const savedModel =
        typeof bound.node.data?.modelRef === "string"
          ? bound.node.data.modelRef
          : bound.node.data?.model;
      if (target.kind === "audio" && isSunoAudioModelRef(savedModel)) {
        if (!supportsSuno) {
          return { status: 426, body: { code: "client_upgrade_required" } };
        }
        if (!hasSuno) {
          // A deliberate switch to another audio model syncs the model first.
          return refuse("invalid_submission");
        }
      }
      if (bound.node.type === "replace") {
        if (
          !command.children.every(
            (child) =>
              child.submission.modelRef === savedModel &&
              isReplaceGenerationChild(child)
          ) ||
          selectAction(currentRegistry, "replace").status !== "configured"
        ) {
          return refuse("invalid_submission");
        }
      } else if (
        command.children.some(
          ({ submission }) =>
            submission.action !== undefined ||
            submission.inputs.some((input) =>
              input.inputKey.startsWith("replace:")
            )
        )
      ) {
        // Find objects uses the text endpoint and has no durable job.
        return refuse("invalid_submission");
      }
      if (
        bound.node.type !== "llmImage" &&
        bound.node.type !== "llmVideo" &&
        command.children.some(({ gen }) => gen.sequence !== undefined)
      ) {
        return refuse("invalid_submission");
      }
      const history = mutation.readHistory(target);
      if (history.kind === "unreadable") {
        return refuse("history_unreadable");
      }
      if (history.kind === "target_gone") {
        return refuse("target_changed");
      }
      if (failure !== null) {
        return refuse(failure, diagnostic);
      }
      if (store.childIdsAreTaken(runs.map(({ runId }) => runId))) {
        return refuse("invalid_submission");
      }
      for (const run of runs) {
        const { modelRef, operationId, contract } = run.recipe.manifest;
        const operation = currentRegistry.lookup(modelRef, operationId);
        if (
          operation?.approval.state !== "approved" ||
          operation.revision !== contract.revision ||
          operation.fingerprint !== contract.fingerprint
        ) {
          return refuse("contract_changed");
        }
        const host = deps.resolveHost(modelRef, run.recipe.requestedMock);
        if (
          !host.ok ||
          host.provider !== run.recipe.provider ||
          host.modelId !== run.recipe.model
        ) {
          return refuse("access_refused");
        }
      }
      const outcome = store.accept({
        ...input,
        runs: segmentImage
          ? runs.map((run) => ({
              ...run,
              recipe: {
                ...run.recipe,
                requirements: { outputMime: "image/png" },
                segmentImage: true,
              },
            }))
          : runs,
        pins,
      });
      if (outcome.status !== "accepted") {
        return reply(false);
      }
      for (const run of runs) {
        const { recipe, acceptedProvenance, outputDecoder } = run;
        const modality = recipe.manifest.outputModality;
        if (modality === "text") {
          continue;
        }
        const route = acceptedProvenance.routePolicy;
        reserveGenerationVideoJob(deps.sqlite, {
          jobId: run.runId,
          modality,
          ownerId: owner.personId,
          app: "muse",
          provider: recipe.provider,
          model: recipe.model,
          bootToken: "",
          now: deps.now(),
          ...(route.kind === "exact-endpoint"
            ? {
                accepted: acceptedProvenance,
                dispatchContract: {
                  version: 1,
                  endpointId: route.endpointId,
                  output: outputDecoder,
                },
              }
            : {}),
        });
      }
      if (
        !mutation.writeProjection(
          target,
          deps.project({
            ...target,
            personId: owner.personId,
            observed: bound.node.data?.generation,
          })
        )
      ) {
        throw new Error("Generation target changed during acceptance");
      }
      return reply(true);
    });
  }

  const locked =
    preflight === null
      ? await withGenerationInputPins(media, owner.personId, pins, () =>
          commit(null)
        )
      : { ok: false };
  const result =
    locked.ok && "value" in locked
      ? locked.value
      : commit(preflight ?? "invalid_submission");
  for (const event of result.events) {
    deps.announce(event);
  }
  if (result.value.status === 202) {
    announceGenerationBatch(deps, owner, command.batchId);
    deps.wake?.();
  }
  return result.value;
}
