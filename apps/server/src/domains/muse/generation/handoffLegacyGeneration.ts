import type { Database } from "bun:sqlite";
import { createHash } from "node:crypto";
import type { GenerationMutation, SyncEvent } from "@splayflo/sync";
import {
  GENERATION_BRIDGE_PROTOCOL,
  GENERATION_PROTOCOL,
  type GenerationTarget,
  summarizeGenerationRuns,
} from "@splayflo/wire";
import { and, eq, isNull, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/bun-sqlite";
import {
  generationBatches,
  generationRuns,
  generationTargets,
  videoJobs,
} from "@/core/db/schema";
import { parseAcceptedProvenance } from "@/domains/muse/store/parseAcceptedProvenance";
import { parseDispatchContract } from "@/domains/muse/store/parseDispatchContract";
import { readVideoJob } from "@/domains/muse/store/sql/readVideoJob";
import type { SyncDeps } from "@/domains/muse/sync/types";
import { isRecord } from "@/types/typeguards/isRecord";
import type { createGenerationStore } from "./createGenerationStore";
import { isPairedGenerationMedia } from "./isPairedGenerationMedia";
import { readGenerationRunView } from "./readGenerationBatchView";
import type { createGenerationProjection } from "./readGenerationProjection";
import { readGenerationTarget } from "./readGenerationTarget";
import {
  readLegacyGeneration,
  retireLegacyGeneration,
} from "./readLegacyGeneration";
import { readLegacyGenerationEvidence } from "./readLegacyGenerationEvidence";
import type { GenerationOwner } from "./types";

type Deps = {
  sqlite: Database;
  sync: SyncDeps;
  store: ReturnType<typeof createGenerationStore>;
  project: ReturnType<typeof createGenerationProjection>;
  now: () => number;
};

const mediaKinds = ["image", "video", "audio", "model"] satisfies Exclude<
  GenerationTarget["kind"],
  "text"
>[];

function fallbackBatchId(lineage: string): string {
  const hex = createHash("sha256").update(lineage).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

function legacyVersionNumber(
  history: ReturnType<GenerationMutation["readHistory"]>,
  runId: string,
  kind: GenerationTarget["kind"]
): number | null {
  if (history.kind !== "present") {
    return null;
  }
  const version = history.record.versions.find(
    ({ id, media, gen }) =>
      id === runId &&
      isRecord(media) &&
      media.kind === kind &&
      isRecord(gen) &&
      gen.modality === kind
  );
  return version && Number.isSafeInteger(version.number) && version.number > 0
    ? version.number
    : null;
}

/** Reconcile the same committed canvas on initial boot and after device refill.
 * Only observation rows are inserted. They carry no recipe or accepted store
 * identity and cannot pass either generation dispatch claim. */
export function handoffLegacyGeneration(
  deps: Deps,
  personId: string,
  canvasId: string
): SyncEvent[] {
  const { sync, sqlite, store, now, project } = deps;
  if (
    (sync.generation?.mode !== "server" &&
      sync.generation?.minimumMutationProtocol !== GENERATION_PROTOCOL) ||
    !store.ownerExists(personId)
  ) {
    return [];
  }
  const owner: GenerationOwner = { personId, world: sync.world };
  const db = drizzle(sqlite);
  return sync.core.mutateGeneration(personId, (mutation) => {
    const nodes = mutation.listNodeIds(canvasId);
    if (!nodes.length) {
      return;
    }
    const at = now();
    const observedNodes = new Set(
      db
        .selectDistinct({ nodeId: generationBatches.nodeId })
        .from(generationBatches)
        .where(
          and(
            eq(generationBatches.personId, personId),
            eq(generationBatches.world, owner.world),
            eq(generationBatches.canvasId, canvasId),
            eq(generationBatches.protocol, GENERATION_BRIDGE_PROTOCOL)
          )
        )
        .all()
        .map(({ nodeId }) => nodeId)
    );
    for (const nodeId of nodes) {
      const node = mutation.readNode(canvasId, nodeId);
      const data = node?.data;
      if (!(node && data)) {
        continue;
      }
      const targetBase = { canvasId, nodeId, incarnation: node.incarnation };
      const observedBatches = observedNodes.has(nodeId)
        ? store
            .listTargetBatches(owner, targetBase)
            .filter(({ protocol }) => protocol === GENERATION_BRIDGE_PROTOCOL)
        : [];
      for (const kind of mediaKinds) {
        const target = { ...targetBase, kind };
        const legacy = readLegacyGeneration(data, kind);
        const observed = new Map(
          observedBatches
            .filter((batch) => batch.kind === kind)
            .flatMap((batch) =>
              store
                .listRuns(owner, batch.batchId)
                .map((run) => [run.runId, run] satisfies [string, typeof run])
            )
        );
        if (
          (legacy === null && observed.size === 0) ||
          !readGenerationTarget(mutation, target).ok
        ) {
          continue;
        }
        const history = mutation.readHistory(target);
        let changed = false;
        for (const existing of observed.values()) {
          const number = legacyVersionNumber(history, existing.runId, kind);
          if (
            number !== null &&
            existing.execution !== "canceled" &&
            existing.execution !== "failed" &&
            existing.deliveryReceipt === null &&
            existing.delivery !== "target_gone"
          ) {
            const outcome = store.getBatch(owner, existing.batchId)
              ?.finalizationReceipt?.outcome;
            if (
              outcome !== undefined &&
              (outcome !== "attention" ||
                readGenerationRunView(existing, true).notice === "none")
            ) {
              continue;
            }
            db.update(generationRuns)
              .set({
                execution: "succeeded",
                output: "ready",
                delivery: "delivered",
                finishedAt: existing.finishedAt ?? at,
                deliveryReceipt: {
                  status: "delivered",
                  versionId: existing.runId,
                  number,
                  at,
                },
              })
              .where(
                and(
                  eq(generationRuns.runId, existing.runId),
                  isNull(generationRuns.deliveryReceipt)
                )
              )
              .run();
            db.update(generationBatches)
              .set({ revision: sql`${generationBatches.revision} + 1` })
              .where(eq(generationBatches.batchId, existing.batchId))
              .run();
            changed = true;
          }
        }
        const retired = new Set<string>();
        const children = (legacy?.runs ?? []).flatMap((run) => {
          const number = legacyVersionNumber(history, run.runId, kind);
          const existing = observed.get(run.runId);
          if (existing) {
            retired.add(run.runId);
            if (
              number === null &&
              run.operation === "cancel" &&
              existing.execution === "executing"
            ) {
              const job = readVideoJob(sqlite, run.runId);
              if (
                job?.status === "running" &&
                isPairedGenerationMedia(existing, job) &&
                store.getBatch(owner, existing.batchId)?.stopRequestedAt ===
                  null
              ) {
                changed =
                  store.stop(owner, existing.batchId, [])?.stopRequestedAt !=
                    null || changed;
              }
            }
            return [];
          }
          // Current-era and prior legacy rows are immutable across refill,
          // including a collision with an accepted run at another target.
          if (
            db
              .select({ id: generationRuns.runId })
              .from(generationRuns)
              .where(eq(generationRuns.runId, run.runId))
              .get()
          ) {
            return [];
          }
          const job = readVideoJob(sqlite, run.runId);
          if (
            job === null &&
            db
              .select({ id: videoJobs.id })
              .from(videoJobs)
              .where(eq(videoJobs.id, run.runId))
              .get()
          ) {
            // An unreadable row still owns this id.
            return [];
          }
          const evidence = readLegacyGenerationEvidence(
            owner,
            target,
            run,
            job ?? undefined,
            number,
            at
          );
          return evidence === null ? [] : [{ run, evidence }];
        });
        const retire = () => {
          const fields = retireLegacyGeneration(data, kind, retired);
          if (
            Object.keys(fields).length > 0 &&
            !mutation.writeLegacyLedger(target, fields)
          ) {
            throw new Error("Legacy generation ledger changed during handoff");
          }
        };
        const publish = () =>
          mutation.writeProjection(
            target,
            project({ ...target, personId, observed: data.generation })
          );
        if (children.length === 0) {
          retire();
          if (changed) {
            publish();
          }
          continue;
        }
        const lineage = JSON.stringify([
          personId,
          sync.world,
          target,
          legacy?.batchId,
          children.map(({ run }) => run.runId),
        ]);
        const batchId =
          legacy?.batchId == null || store.hasBatch(legacy.batchId)
            ? fallbackBatchId(lineage)
            : legacy.batchId;
        if (store.hasBatch(batchId)) {
          continue;
        }
        const columns = {
          personId,
          world: sync.world,
          canvasId,
          nodeId,
          incarnationClient: node.incarnation.client,
          incarnationClock: node.incarnation.clock,
        };
        db.insert(generationBatches)
          .values({
            ...columns,
            batchId,
            kind,
            status: "accepted",
            protocol: GENERATION_BRIDGE_PROTOCOL,
            schemaVersion: 1,
            digest: `sha256:${createHash("sha256").update(lineage).digest("hex")}`,
            startedAt: Math.min(
              ...children.map(
                ({ run, evidence }) =>
                  run.startedAt ?? evidence.job?.createdAt ?? at
              )
            ),
            acceptedAt: at,
            timeZone: "UTC",
            phase: "running",
          })
          .run();
        db.insert(generationRuns)
          .values(
            children.map(({ run, evidence }, launchIndex) => {
              const job = evidence.job;
              const mock = job === null ? null : job.provider === "mock";
              const accepted =
                job && parseAcceptedProvenance(job.acceptedProvenance);
              const dispatch =
                job && parseDispatchContract(job.dispatchContract);
              const { accepted: _unverified, ...draft } = run.gen ?? {};
              const gen =
                run.gen === null
                  ? null
                  : {
                      ...draft,
                      ...(mock === null ? {} : { mock }),
                      ...(accepted ? { accepted } : {}),
                    };
              return {
                personId,
                batchId,
                kind,
                launchIndex,
                runId: run.runId,
                submission: {
                  gen,
                  input: run.input,
                  legacyOperation: run.operation,
                  legacyOutcome: run.settledOutcome,
                  legacyStartedAt: run.startedAt,
                  ...(job
                    ? {
                        legacyJob: {
                          provider: job.provider,
                          createdAt: job.createdAt,
                        },
                      }
                    : {}),
                },
                acceptedProvenance: accepted ?? null,
                outputDecoder:
                  dispatch?.output ??
                  (job ? { decoder: { id: "legacy-media" } } : null),
                mock,
                providerJobId: job?.upstreamJobId,
                dispatchedAt: job?.dispatchedAt,
                execution: evidence.execution,
                output: evidence.output,
                diagnostic: evidence.diagnostic,
                finishedAt:
                  evidence.execution === "executing"
                    ? null
                    : (evidence.job?.updatedAt ?? at),
                ...(evidence.deliveredNumber === null
                  ? {}
                  : {
                      delivery: "delivered",
                      deliveryReceipt: {
                        status: "delivered",
                        versionId: run.runId,
                        number: evidence.deliveredNumber,
                        at,
                      },
                    }),
              } satisfies typeof generationRuns.$inferInsert;
            })
          )
          .run();
        // The bridge saved the pending Stop before sending any cancels.
        if (children.some(({ evidence }) => evidence.stopRequested === true)) {
          store.stop(owner, batchId, []);
        }
        if (store.getActiveBatchId(owner, target) === null) {
          db.insert(generationTargets)
            .values({
              ...columns,
              activeBatchId: batchId,
            })
            .onConflictDoUpdate({
              target: [
                generationTargets.personId,
                generationTargets.world,
                generationTargets.canvasId,
                generationTargets.nodeId,
                generationTargets.incarnationClient,
                generationTargets.incarnationClock,
              ],
              set: { activeBatchId: batchId },
            })
            .run();
        }
        const summary = summarizeGenerationRuns(
          store
            .listRuns(owner, batchId)
            .map((run) => readGenerationRunView(run)),
          "finalized",
          kind
        );
        // A batch already settled by the browser has no new cursor to apply.
        if (summary?.outcome !== undefined) {
          store.finalize(owner, batchId, {
            outcome: summary.outcome,
            cursorRunId: null,
          });
        }
        for (const { run } of children) {
          retired.add(run.runId);
        }
        retire();
        publish();
      }
    }
  }).events;
}
