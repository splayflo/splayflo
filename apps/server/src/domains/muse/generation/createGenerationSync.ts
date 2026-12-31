import type { Database } from "bun:sqlite";
import { createSyncCore, parseDocId, type SyncEvent } from "@splayflo/sync";
import {
  GENERATION_BRIDGE_PROTOCOL,
  GENERATION_OUTBOX_CAPABILITY,
  GENERATION_PROTOCOL,
  type GenerationCapability,
  hasGenerationGuard,
} from "@splayflo/wire";
import { and, asc, eq, isNotNull, isNull } from "drizzle-orm";
import {
  generationBatches,
  generationRuns,
  syncDocs,
  syncStore as syncStoreIdentity,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { createSharedCanvasPolicy } from "@/domains/muse/agentAccess/createSharedCanvasPolicy";
import { createSyncStore } from "@/domains/muse/sync/createSyncStore";
import type { SyncDeps } from "@/domains/muse/sync/types";
import { createGenerationStore } from "./createGenerationStore";
import { handoffLegacyGeneration } from "./handoffLegacyGeneration";
import { targetOfBatch } from "./readGenerationBatchView";
import { createGenerationProjection } from "./readGenerationProjection";
import {
  readSunoHistoryTarget,
  type SunoHistoryTargetReader,
} from "./readSunoHistoryTarget";
import { validateGenerationHistory } from "./validateGenerationHistory";

/** The same sync core and SQLite connection serve authenticated exchange,
 * boot repair, acceptance, and later generation mutations. */
export function createGenerationSync(args: {
  db: AppDatabase;
  sqlite: Database;
  now: () => number;
  worldFor: (storeId: string) => string;
  mode?: GenerationCapability["mode"];
  minimumOutboxCapability?: typeof GENERATION_OUTBOX_CAPABILITY;
  sharedCanvas?: boolean;
  /** Exercises the pre-protection protocol-1 server in isolated fixtures. */
  legacyOutboxForTests?: true;
}) {
  const { db, sqlite, now } = args;
  const syncStore = createSyncStore({ db, sqlite, now });
  const storeId = syncStore.storeId();
  const mode = args.mode ?? "bridge";
  const storedFloor = db
    .select({ protocol: syncStoreIdentity.minimumMuseMutationProtocol })
    .from(syncStoreIdentity)
    .where(eq(syncStoreIdentity.storeId, storeId))
    .get()?.protocol;
  if (
    storedFloor !== GENERATION_BRIDGE_PROTOCOL &&
    storedFloor !== GENERATION_PROTOCOL
  ) {
    throw new Error("Unsupported stored Muse mutation protocol");
  }
  const fenced =
    mode === "server" ||
    storedFloor === GENERATION_PROTOCOL ||
    args.minimumOutboxCapability === GENERATION_OUTBOX_CAPABILITY;
  if (fenced && storedFloor === GENERATION_BRIDGE_PROTOCOL) {
    db.update(syncStoreIdentity)
      .set({ minimumMuseMutationProtocol: GENERATION_PROTOCOL })
      .where(eq(syncStoreIdentity.storeId, storeId))
      .run();
  }
  const world = args.worldFor(storeId);
  const store = createGenerationStore(sqlite, now);
  const project = createGenerationProjection(store, world);
  const core = createSyncCore(syncStore, {
    now,
    sharedCanvas:
      args.sharedCanvas === undefined
        ? undefined
        : createSharedCanvasPolicy({
            db,
            now,
            allowNewEligibility: args.sharedCanvas,
          }),
    generationProjection: project,
    deliveredGenerationVersions(personId, canvasId, nodeId) {
      const versions = new Map<string, number>();
      for (const { receipt } of db
        .select({ receipt: generationRuns.deliveryReceipt })
        .from(generationRuns)
        .innerJoin(
          generationBatches,
          eq(generationRuns.batchId, generationBatches.batchId)
        )
        .where(
          and(
            eq(generationRuns.personId, personId),
            eq(generationBatches.personId, personId),
            eq(generationBatches.world, world),
            eq(generationBatches.canvasId, canvasId),
            eq(generationBatches.nodeId, nodeId),
            eq(generationRuns.delivery, "delivered"),
            isNotNull(generationRuns.deliveryReceipt)
          )
        )
        .all()) {
        if (receipt?.status === "delivered") {
          versions.set(receipt.versionId, receipt.number);
        }
      }
      return versions;
    },
    validateGenerationHistory,
    hasGenerationGuard,
  });
  const sync: SyncDeps = {
    core,
    world,
    storeId,
    generation: {
      protocol: GENERATION_PROTOCOL,
      mode,
      ...(fenced ? { minimumMutationProtocol: GENERATION_PROTOCOL } : {}),
      ...(fenced && !args.legacyOutboxForTests
        ? { minimumOutboxCapability: GENERATION_OUTBOX_CAPABILITY }
        : {}),
    },
  };
  if (fenced) {
    sync.handoffLegacy = (personId, canvasId) =>
      handoffLegacyGeneration(
        { sqlite, sync, store, project, now },
        personId,
        canvasId
      );
  }
  const readSunoTarget: SunoHistoryTargetReader = (
    owner,
    batchId,
    versionId
  ) => {
    const batch = owner.world === world ? store.getBatch(owner, batchId) : null;
    if (!batch) {
      return "version_gone";
    }
    return core.mutateGeneration(owner.personId, (mutation) =>
      readSunoHistoryTarget(mutation, targetOfBatch(batch), versionId)
    ).value;
  };
  return {
    store,
    sync,
    syncStore,
    project,
    readSunoTarget,
    repair(announce: (event: SyncEvent) => void) {
      if (sync.handoffLegacy !== undefined) {
        for (const { personId, docId } of db
          .select({ personId: syncDocs.personId, docId: syncDocs.docId })
          .from(syncDocs)
          .where(
            and(
              eq(syncDocs.kind, "canvas"),
              isNull(syncDocs.deletedAt),
              isNull(syncDocs.removedAt)
            )
          )
          .orderBy(asc(syncDocs.createdAt), asc(syncDocs.docId))
          .all()) {
          const parsed = parseDocId(docId);
          if (parsed?.kind === "canvas") {
            for (const event of sync.handoffLegacy(personId, parsed.canvasId)) {
              announce(event);
            }
          }
        }
      }
      for (const {
        personId,
        canvasId,
        nodeId,
        client,
        clock,
      } of store.listProjectionTargets(world)) {
        if (
          canvasId === null ||
          nodeId === null ||
          client === null ||
          clock === null
        ) {
          throw new Error("Unreadable generation projection target");
        }
        const target = { canvasId, nodeId, incarnation: { client, clock } };
        const { events } = core.mutateGeneration(personId, (mutation) => {
          const node = mutation.readNode(canvasId, nodeId);
          if (node) {
            mutation.writeProjection(
              target,
              project({
                ...target,
                personId,
                observed: node.data?.generation,
              })
            );
          }
        });
        for (const event of events) {
          announce(event);
        }
      }
    },
  };
}
