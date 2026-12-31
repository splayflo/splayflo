import type { SequenceAction } from "@splayflo/flow/headless";
import {
  type LlmModality,
  type OperationAvailability,
  parseModelRef,
  resolveCatalogAccess,
} from "@splayflo/models";
import {
  SEGMENT_IMAGE_MODEL,
  SEGMENT_IMAGE_OPERATION,
} from "@splayflo/models/contracts/models/fal/sam3Image";
import { isSunoAudioModelRef } from "@splayflo/models/contracts/models/kie/sunoAudio";
import {
  type MuseAction,
  supportsMuseAction,
} from "@splayflo/models/contracts/routing/supportsMuseAction";
import { isSameJson as same } from "@splayflo/sync";
import {
  decodeGenerationPut,
  GENERATION_OUTBOX_CAPABILITY,
  MODEL3D_CREATION_REVISION,
  SUNO_AUDIO_CAPABILITY,
} from "@splayflo/wire";
import { and, desc, eq, isNull, or } from "drizzle-orm";
import type { Person } from "@/core/auth/types";
import { sunoAudioCanRun } from "@/core/llm/adapters/kie/sunoAudioOrigins";
import { operationAvailability } from "@/core/llm/catalog/operationAvailability";
import {
  museActionCatalog,
  selectAction,
} from "@/core/llm/contracts/museActionPolicy";
import { defaultHostId } from "@/core/llm/provider";
import { acceptGenerationBatch } from "@/domains/muse/generation/acceptGenerationBatch";
import {
  readGenerationBatchView,
  targetOfBatch,
} from "@/domains/muse/generation/readGenerationBatchView";
import { runGenerationAction } from "@/domains/muse/generation/runGenerationAction";
import { stopGenerationBatch } from "@/domains/muse/generation/stopGenerationBatch";
import { agentAvailabilityNotice } from "./agentAvailabilityNotice";
import {
  type AgentToolContext,
  type AgentToolDeps,
  binding,
  matches,
  unavailable,
} from "./createAgentToolContext";
import { dataOf, identityOf, nodesOf, sameIdentity } from "./graph/graphState";
import { prepareAgentGeneration } from "./prepareAgentGeneration";
import { prepareAgentSubmission } from "./prepareAgentSubmission";
import type { AgentActor } from "./types";

// Discovery and preparation must agree on both the mode and audio capability.
function agentAvailability(
  generation: NonNullable<AgentToolDeps["generation"]>,
  person: Person,
  model: string,
  mock: boolean
): OperationAvailability {
  const host = parseModelRef(model)?.host;
  const route = generation.resolveHost(model, mock);
  if (
    !host ||
    (isSunoAudioModelRef(model) &&
      (generation.sync.generation?.mode !== "server" ||
        generation.sync.generation.minimumOutboxCapability !==
          GENERATION_OUTBOX_CAPABILITY ||
        !sunoAudioCanRun(model, mock)))
  ) {
    return { state: "unavailable", reason: "route-unavailable" };
  }
  return operationAvailability({
    host,
    mock,
    person,
    route,
  });
}

export function createAgentGenerationTools({
  deps,
  db,
  access,
  feed,
  authorized,
  refs,
  holds,
  latest,
  loadCatalog,
}: AgentToolContext) {
  return {
    async generation(
      actor: AgentActor,
      canvas: string,
      node: string,
      action:
        | "prepare"
        | "run"
        | "status"
        | "stop"
        | "check"
        | "retry-result"
        | "dismiss",
      mode: "mock" | "billable" | undefined,
      planToken?: string,
      batchId?: string,
      runId?: string,
      commandId?: string,
      preparedInput?: unknown,
      sequence?: SequenceAction
    ) {
      const depsGen = deps.generation;
      if (!depsGen || depsGen.sync.generation?.mode !== "server") {
        return unavailable();
      }
      const owner = { personId: actor.personId, world: depsGen.sync.world };
      const read = action === "status" || action === "prepare";
      const scope = authorized(actor, canvas, read ? "view" : "edit", (c) => {
        const identity = identityOf(node, nodesOf(c.graph.doc).get(node));
        return identity && c.connection.execution
          ? { binding: binding(c), identity }
          : null;
      });
      if (!scope) {
        return unavailable();
      }
      const target = {
        canvasId: scope.binding.canvasId,
        nodeId: node,
        incarnation: scope.identity.incarnation,
      };
      const boundBatch = (id: string) => {
        const batch = depsGen.store.getBatch(owner, id);
        const t = batch && targetOfBatch(batch);
        return t &&
          t.canvasId === target.canvasId &&
          t.nodeId === node &&
          same(t.incarnation, target.incarnation)
          ? batch
          : null;
      };
      if (action === "status") {
        const batches = depsGen.store
          .listTargetBatches(owner, target)
          .map((b) => readGenerationBatchView(depsGen.store, owner, b, true));
        const uncertain = batches.some(
          (batch) =>
            "runs" in batch &&
            batch.runs.some(
              (run) =>
                run.notice === "open" &&
                (run.execution === "submission_unknown" ||
                  run.execution === "result_unknown")
            )
        );
        return {
          kind: "batches",
          batches,
          ...(uncertain
            ? {
                message:
                  "A run may have been billed. Check its existing status and History before requesting a new run.",
              }
            : {}),
        };
      }
      if (action !== "prepare" && action !== "run") {
        if (!(batchId && boundBatch(batchId))) {
          return unavailable();
        }
        if (action === "stop") {
          return (
            stopGenerationBatch(depsGen, owner, batchId, null) ?? unavailable()
          );
        }
        return runId && commandId
          ? (runGenerationAction(depsGen, owner, batchId, {
              action,
              runId,
              commandId,
            }) ?? unavailable())
          : unavailable();
      }
      const token = planToken ? refs.open(planToken) : null;
      if (
        action === "run" &&
        (token?.kind !== "run" ||
          !matches(scope.binding, token) ||
          token.nodeId !== node ||
          token.mock !== (mode === "mock"))
      ) {
        return unavailable();
      }
      const id = token?.kind === "run" ? token.batchId : crypto.randomUUID();
      if (action === "run") {
        const existing = boundBatch(id);
        if (existing) {
          return readGenerationBatchView(depsGen.store, owner, existing, true);
        }
      }
      const catalog = await loadCatalog();
      const prepared = authorized(actor, canvas, "edit", (ctx) => {
        const card = nodesOf(ctx.graph.doc).get(node);
        const identity = identityOf(node, card);
        if (
          !(
            ctx.connection.execution &&
            mode &&
            card &&
            identity &&
            sameIdentity(identity, scope.identity)
          )
        ) {
          return null;
        }
        // Segment Image has a fixed operation and no saved modelRef. Neither
        // the generic card planner nor a supplied manifest enables execution.
        if (card.get("type") === "segmentImage") {
          const person = depsGen.readOwner(actor.personId);
          if (!person) {
            return null;
          }
          const model = SEGMENT_IMAGE_MODEL;
          const approved = catalog?.registry
            .lookupApprovedModel(model)
            ?.operations.some(
              (op) => op.operationId === SEGMENT_IMAGE_OPERATION
            );
          const route: OperationAvailability = approved
            ? agentAvailability(depsGen, person, model, mode === "mock")
            : { state: "unavailable", reason: "route-unavailable" };
          const notice =
            route.state === "unavailable"
              ? agentAvailabilityNotice(
                  catalog ? route.reason : "catalog-unavailable"
                )
              : null;
          return {
            refusal: {
              kind: "refused",
              code: "unsupported_node",
              action: "segmentImage",
              editorOnly: true,
              model,
              ...(notice ? { reason: notice.reason } : {}),
              message: notice
                ? `Segment Image requires the Muse editor and SAM 3. ${notice.message}`
                : "Use Segment Image in Muse. Connect an image and describe the object to find.",
            },
          };
        }
        if (!catalog) {
          return {
            refusal: {
              ...unavailable(),
              ...agentAvailabilityNotice("catalog-unavailable"),
            },
          };
        }
        const { registry, fallback } = catalog;
        if (card.get("type") === "replace") {
          const saved = dataOf(card)?.get("modelRef");
          const model = typeof saved === "string" ? saved : "";
          const choice = selectAction(registry, "replace");
          const person = depsGen.readOwner(actor.personId);
          if (!person) {
            return null;
          }
          const compatible = (ref: string) =>
            registry
              .lookupApprovedModel(ref)
              ?.operations.some((op) => supportsMuseAction(op, "replace"));
          const availability = (ref: string) =>
            agentAvailability(depsGen, person, ref, mode === "mock");
          if (choice.status !== "configured" || !compatible(model)) {
            const alternatives =
              choice.status === "configured"
                ? fallback.flatMap(({ id }) =>
                    compatible(id) && availability(id).state === "available"
                      ? [id]
                      : []
                  )
                : [];
            return {
              refusal: {
                kind: "refused",
                code:
                  preparedInput === undefined
                    ? "unsupported_node"
                    : "invalid_submission",
                ...agentAvailabilityNotice(
                  choice.status === "configured"
                    ? "model-unavailable"
                    : choice.status,
                  model,
                  "replace"
                ),
                action: "replace",
                alternatives,
                ...(alternatives.length
                  ? {
                      guidance:
                        "Verify the source format, image count and settings against each candidate before choosing an editor.",
                    }
                  : {}),
              },
            };
          }
          if (preparedInput === undefined) {
            const route = availability(model);
            return {
              refusal:
                route.state === "unavailable"
                  ? {
                      ...unavailable(),
                      ...agentAvailabilityNotice(
                        route.reason,
                        model,
                        "replace"
                      ),
                    }
                  : {
                      kind: "refused",
                      code: "unsupported_node",
                      model,
                      message:
                        "Mark the source in the Replace editor and supply its frozen preparedInput for review.",
                    },
            };
          }
        }
        return {
          source:
            preparedInput !== undefined
              ? prepareAgentSubmission(
                  ctx,
                  node,
                  registry,
                  mode === "mock",
                  id,
                  preparedInput,
                  (token) => {
                    const f = refs.open(token);
                    return f?.kind === "upload" && matches(binding(ctx), f)
                      ? f.media
                      : null;
                  },
                  (hash) => holds(actor.personId, hash)
                )
              : prepareAgentGeneration(
                  ctx,
                  node,
                  registry,
                  mode === "mock",
                  id,
                  sequence
                ),
          at: latest(ctx),
          grantId: ctx.grant.id,
        };
      });
      if (!prepared) {
        return unavailable();
      }
      if ("refusal" in prepared) {
        return prepared.refusal;
      }
      const { source } = prepared;
      if (source.kind !== "ready") {
        return source;
      }
      const person = depsGen.readOwner(actor.personId);
      if (!person) {
        return unavailable();
      }
      const availability = agentAvailability(
        depsGen,
        person,
        source.modelRef,
        mode === "mock"
      );
      if (availability.state === "unavailable") {
        return {
          ...unavailable(),
          ...agentAvailabilityNotice(availability.reason, source.modelRef),
        };
      }
      if (action === "prepare") {
        return {
          kind: "prepared",
          model: source.modelRef,
          count: source.count,
          operation: source.operation,
          mode,
          submissions: source.command.children.map(
            ({ submission, assets, gen, originals, requirements }) => ({
              submission,
              assets,
              gen,
              originals,
              requirements,
            })
          ),
          batchId: id,
          plan: refs.seal({
            ...scope.binding,
            kind: "run",
            mock: mode === "mock",
            nodeId: node,
            batchId: id,
            revision: source.revision,
          }),
        };
      }
      if (token?.kind !== "run" || source.revision !== token.revision) {
        return {
          kind: "refused",
          code: "stale_plan",
          message:
            "The plan changed. Inspect the card and prepare a new plan for review.",
        };
      }
      const command = decodeGenerationPut(source.command);
      if (!command) {
        return { kind: "refused", code: "invalid_submission" };
      }
      const admission = await acceptGenerationBatch(
        depsGen,
        owner,
        command,
        String(MODEL3D_CREATION_REVISION),
        SUNO_AUDIO_CAPABILITY,
        () =>
          access.executionAllowed(
            actor,
            target.canvasId,
            scope.binding.sharingRevision
          ) &&
          (db
            .select({ sequence: feed.sequence })
            .from(feed)
            .where(
              and(
                eq(feed.personId, actor.personId),
                eq(feed.storeId, actor.storeId),
                eq(feed.canvasId, target.canvasId),
                or(isNull(feed.grantId), eq(feed.grantId, prepared.grantId))
              )
            )
            .orderBy(desc(feed.sequence))
            .limit(1)
            .get()?.sequence ?? 0) === prepared.at
      ).catch(() => null);
      if (!authorized(actor, canvas, "edit", (c) => c.connection.execution)) {
        return unavailable();
      }
      if (!admission) {
        return {
          ...unavailable(),
          batchId: id,
          reason: "submission-unknown",
          message:
            "Acceptance is uncertain. Check generation status for this batch before retrying with the same plan.",
        };
      }
      const { body, status } = admission;
      return status < 300
        ? body
        : { kind: "refused", code: "admission_refused", outcome: body };
    },
    async modelCatalog(
      actor: AgentActor,
      canvas: string,
      modality: LlmModality,
      mock: boolean,
      model?: string
    ) {
      const generation = deps.generation;
      if (!(generation && authorized(actor, canvas, "view", () => true))) {
        return unavailable();
      }
      const catalog = await loadCatalog();
      return (
        authorized(actor, canvas, "view", (ctx) => {
          const person = generation.readOwner(actor.personId);
          if (!person) {
            return unavailable();
          }
          if (!catalog) {
            return {
              ...unavailable(),
              ...agentAvailabilityNotice("catalog-unavailable"),
            };
          }
          const { fallback, registry } = catalog;
          const actions = museActionCatalog(registry, defaultHostId());
          const canExecute =
            ctx.grant.role === "edit" &&
            access.executionAllowed(
              actor,
              ctx.canvas.canvasId,
              ctx.canvas.sharingRevision
            );
          const rows = resolveCatalogAccess({
            models: fallback,
            registry,
            modality,
            availability: (m) =>
              canExecute
                ? agentAvailability(generation, person, m.id, mock)
                : { state: "unavailable", reason: "person-denied" },
          }).map(actions.annotate);
          const notices: Partial<
            Record<
              MuseAction | "model",
              ReturnType<typeof agentAvailabilityNotice>
            >
          > = {};
          const relevant: MuseAction[] =
            modality === "image"
              ? ["replace"]
              : modality === "text"
                ? ["nameText", "nameImage", "findObjects"]
                : [];
          for (const action of relevant) {
            const status = actions.status[action];
            if (status !== "configured") {
              notices[action] = agentAvailabilityNotice(
                status,
                undefined,
                action
              );
              continue;
            }
            for (const row of rows) {
              const selected = row.operationSummaries?.find((op) =>
                action === "replace"
                  ? op.museActions?.replace === "default"
                  : op.museActions?.[action]
              );
              if (selected?.availability.state === "unavailable") {
                notices[action] = agentAvailabilityNotice(
                  selected.availability.reason,
                  row.id,
                  action
                );
              }
            }
          }
          const filtered = rows.filter(
            (m) => model === undefined || m.id === model
          );
          if (model && !filtered.length) {
            notices.model = agentAvailabilityNotice("model-unavailable", model);
          }
          return {
            kind: "models",
            museActionStatus: actions.status,
            notices,
            models: filtered.map((m) => ({
              id: m.id,
              name: m.name,
              operations: m.operationSummaries?.map((op) =>
                op.availability.state === "unavailable"
                  ? {
                      ...op,
                      message: agentAvailabilityNotice(op.availability.reason)
                        .message,
                    }
                  : op
              ),
              ...(model
                ? { contract: registry.lookupApprovedModel(m.id) }
                : {}),
            })),
          };
        }) ?? unavailable()
      );
    },
  };
}
