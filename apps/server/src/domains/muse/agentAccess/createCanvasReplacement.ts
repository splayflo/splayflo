import {
  CANVAS_NODES,
  CANVAS_REPLACEMENT_MAX_BYTES,
  CANVAS_REPLACEMENT_MAX_ROWS,
  CanvasReplacementRejected,
  canvasDocId,
  type ExchangeMessage,
  isSameJson,
  LIST_DOC_ID,
  parseDocId,
  parseSyncMessage,
  readNodeIncarnation,
  type SharedCanvasManifest,
  updateMessage,
} from "@splayflo/sync";
import { and, asc, eq, isNotNull, sql } from "drizzle-orm";
import {
  generationTargets,
  museAgentReplacementRows,
  museAgentReplacements,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { createAgentAccess } from "./createAgentAccess";
import type { AgentAnnouncer, AgentCanvasScope } from "./types";

const REPLACEMENT_TTL_MS = 60 * 60 * 1000;

const refused = (code: string) => ({ kind: "refused", code });

class ReplacementBaselineMismatch extends Error {}

/** Private multipart replacement. Uploaded rows are published in one sync commit. */
export function createCanvasReplacement(deps: {
  db: AppDatabase;
  access: ReturnType<typeof createAgentAccess>;
  now: () => number;
  announce: AgentAnnouncer;
  world: string;
}) {
  const { db, access, now } = deps;
  const operations = museAgentReplacements;
  const rows = museAgentReplacementRows;

  const operationKey = (scope: AgentCanvasScope, id: string) =>
    and(
      eq(operations.personId, scope.personId),
      eq(operations.storeId, scope.storeId),
      eq(operations.canvasId, scope.canvasId),
      eq(operations.id, id)
    );
  const rowKey = (scope: AgentCanvasScope, id: string) =>
    and(
      eq(rows.personId, scope.personId),
      eq(rows.storeId, scope.storeId),
      eq(rows.canvasId, scope.canvasId),
      eq(rows.replacementId, id)
    );
  const find = (scope: AgentCanvasScope, id: string) =>
    db.select().from(operations).where(operationKey(scope, id)).get();
  const received = (scope: AgentCanvasScope, id: string) =>
    db
      .select({ ordinal: rows.ordinal })
      .from(rows)
      .where(rowKey(scope, id))
      .orderBy(asc(rows.ordinal))
      .all()
      .map(({ ordinal }) => ordinal);

  function cancel(scope: AgentCanvasScope, id: string) {
    db.update(operations)
      .set({ status: "cancelled" })
      .where(and(operationKey(scope, id), eq(operations.status, "pending")))
      .run();
    db.delete(rows).where(rowKey(scope, id)).run();
  }

  function reply(scope: AgentCanvasScope, id: string) {
    let operation = find(scope, id);
    if (operation?.status === "pending" && now() >= operation.expiresAt) {
      cancel(scope, id);
      operation = find(scope, id);
    }
    if (operation === undefined) {
      return null;
    }
    return {
      kind: operation.status,
      expiresAt: operation.expiresAt,
      received: operation.status === "pending" ? received(scope, id) : [],
    };
  }

  return {
    status(personId: string, canvasId: string, id: string) {
      return (
        access.mutateOwner(personId, canvasId, ({ storeId }) =>
          reply({ personId, storeId, canvasId }, id)
        )?.value ?? null
      );
    },
    begin(
      personId: string,
      canvasId: string,
      id: string,
      expectedRows: number,
      baseManifest: SharedCanvasManifest,
      recoveryManifest?: SharedCanvasManifest
    ) {
      return (
        access.mutateOwner(personId, canvasId, (tx) => {
          const scope = { personId, storeId: tx.storeId, canvasId };
          if (
            !Number.isSafeInteger(expectedRows) ||
            expectedRows < 1 ||
            expectedRows > CANVAS_REPLACEMENT_MAX_ROWS
          ) {
            return refused("size_limit");
          }
          const previous = find(scope, id);
          const recordedManifest = {
            ...baseManifest,
            // Persist the source expectation with the operation's compare-and-swap
            // precondition so an ID retry cannot substitute either manifest.
            ...(recoveryManifest === undefined
              ? {}
              : { recovery: recoveryManifest }),
          };
          if (previous !== undefined) {
            return previous.status === "cancelled" ||
              (previous.expectedRows === expectedRows &&
                isSameJson(previous.baseManifest, recordedManifest))
              ? reply(scope, id)
              : refused("request_reused");
          }
          if (access.store.hasCanvasOnlyGrant(scope)) {
            return refused("canvas_shared");
          }
          const at = now();
          const pending = access.store.pendingReplacement(scope);
          if (pending !== undefined) {
            if (at < pending.expiresAt) {
              return refused("replacement_pending");
            }
            cancel(scope, pending.id);
          }
          const live = tx.readManifest();
          if (live === null || !isSameJson(live, baseManifest)) {
            return refused("baseline_mismatch");
          }
          if (recoveryManifest !== undefined) {
            access.store.enrollCanvas(scope, id, at);
          }
          db.insert(operations)
            .values({
              ...scope,
              id,
              expectedRows,
              baseManifest: recordedManifest,
              status: "pending",
              beganAt: at,
              expiresAt: at + REPLACEMENT_TTL_MS,
            })
            .run();
          return reply(scope, id);
        })?.value ?? null
      );
    },
    stage(
      personId: string,
      canvasId: string,
      id: string,
      firstOrdinal: number,
      messages: readonly ExchangeMessage[]
    ) {
      return (
        access.mutateOwner(personId, canvasId, ({ storeId }) => {
          const scope = { personId, storeId, canvasId };
          const operation = find(scope, id);
          if (operation?.status !== "pending" || now() >= operation.expiresAt) {
            return refused("stale_replacement");
          }
          if (
            !Number.isSafeInteger(firstOrdinal) ||
            firstOrdinal < 0 ||
            messages.length === 0 ||
            firstOrdinal + messages.length > operation.expectedRows
          ) {
            return refused("invalid_rows");
          }
          const added: (typeof museAgentReplacementRows.$inferInsert)[] = [];
          for (const [index, { docId, message }] of messages.entries()) {
            const ordinal = firstOrdinal + index;
            const parsed = parseDocId(docId);
            const sync = parseSyncMessage(message);
            if (
              parsed === null ||
              (parsed.kind !== "list" && parsed.canvasId !== canvasId) ||
              sync.type !== "update"
            ) {
              return refused("invalid_rows");
            }
            const existing = db
              .select({ docId: rows.docId, update: rows.update })
              .from(rows)
              .where(and(rowKey(scope, id), eq(rows.ordinal, ordinal)))
              .get();
            const update = Buffer.from(sync.update);
            if (existing === undefined) {
              added.push({
                ...scope,
                replacementId: id,
                ordinal,
                docId,
                update,
              });
            } else if (
              existing.docId !== docId ||
              !existing.update.equals(update)
            ) {
              return refused("request_reused");
            }
          }
          const total =
            db
              .select({
                bytes: sql<number>`coalesce(sum(length(${rows.update})), 0)`,
              })
              .from(rows)
              .where(rowKey(scope, id))
              .get()?.bytes ?? 0;
          if (
            added.reduce((bytes, row) => bytes + row.update.length, total) >
            CANVAS_REPLACEMENT_MAX_BYTES
          ) {
            return refused("size_limit");
          }
          for (const row of added) {
            db.insert(rows).values(row).run();
          }
          return reply(scope, id);
        })?.value ?? null
      );
    },
    commit(personId: string, canvasId: string, id: string) {
      try {
        const result = access.mutateOwner(personId, canvasId, (tx) => {
          const scope = { personId, storeId: tx.storeId, canvasId };
          const operation = find(scope, id);
          if (operation?.status === "committed") {
            return reply(scope, id);
          }
          if (operation?.status !== "pending" || now() >= operation.expiresAt) {
            return refused("stale_replacement");
          }
          const { baseManifest } = operation;
          const { graph, listing, histories } = baseManifest;
          const base = tx.readManifest();
          if (
            base === null ||
            !isSameJson(base, { graph, listing, histories })
          ) {
            cancel(scope, id);
            return refused("baseline_mismatch");
          }
          const protectedTarget = db
            .select({ id: generationTargets.nodeId })
            .from(generationTargets)
            .where(
              and(
                eq(generationTargets.personId, personId),
                eq(generationTargets.world, deps.world),
                eq(generationTargets.canvasId, canvasId),
                isNotNull(generationTargets.activeBatchId)
              )
            )
            .limit(1)
            .get();
          if (protectedTarget !== undefined) {
            cancel(scope, id);
            return refused("generation-active");
          }
          const staged = db
            .select({
              docId: rows.docId,
              ordinal: rows.ordinal,
              update: rows.update,
            })
            .from(rows)
            .where(rowKey(scope, id))
            .orderBy(asc(rows.ordinal))
            .all();
          const stagedDocs = new Set(staged.map(({ docId }) => docId));
          if (
            staged.length !== operation.expectedRows ||
            staged.some(({ ordinal }, index) => ordinal !== index) ||
            staged.at(-1)?.docId !== LIST_DOC_ID ||
            stagedDocs.size !== staged.length
          ) {
            return refused("incomplete_replacement");
          }
          const recovering = "recovery" in baseManifest;
          const previousNodes = recovering
            ? tx.readCanvas()?.doc.getMap(CANVAS_NODES)
            : undefined;
          const priorIdentities = new Map(
            [...(previousNodes ?? [])].map(([id, node]) => [
              id,
              readNodeIncarnation(node),
            ])
          );
          tx.applyReplacement(
            staged.map(({ docId, update }) => ({
              docId,
              message: updateMessage(update),
            }))
          );
          const result = tx.readManifest();
          if (result === null) {
            throw new CanvasReplacementRejected();
          }
          if (recovering) {
            const recovered = tx.readCanvas()?.doc.getMap(CANVAS_NODES);
            // Replaying the existing mirror cannot stand in for restoring a source.
            if (
              !(
                isSameJson(result, baseManifest.recovery) &&
                stagedDocs.has(canvasDocId(canvasId)) &&
                Object.keys(result.histories).every((docId) =>
                  stagedDocs.has(docId)
                )
              ) ||
              recovered === undefined ||
              [...recovered].some(([id, node]) => {
                const incarnation = readNodeIncarnation(node);
                return (
                  incarnation === null ||
                  isSameJson(incarnation, priorIdentities.get(id))
                );
              })
            ) {
              throw new ReplacementBaselineMismatch();
            }
          }
          const at = now();
          db.update(operations)
            .set({ status: "committed", committedAt: at })
            .where(operationKey(scope, id))
            .run();
          db.delete(rows).where(rowKey(scope, id)).run();
          if (
            access.store.canvas(scope) === undefined &&
            access.store.libraryAudience(scope).active > 0
          ) {
            access.store.trackLibraryView(scope);
          }
          access.store.invalidateCanvasEdits(scope, recovering);
          access.store.appendFeed(scope, "replacement", at);
          return reply(scope, id);
        });
        for (const event of result?.events ?? []) {
          deps.announce(event);
        }
        return result?.value ?? null;
      } catch (error) {
        if (error instanceof ReplacementBaselineMismatch) {
          return refused("baseline_mismatch");
        }
        if (error instanceof CanvasReplacementRejected) {
          return refused("invalid_rows");
        }
        throw error;
      }
    },
    cancel(personId: string, canvasId: string, id: string) {
      return (
        access.mutateOwner(personId, canvasId, (tx) => {
          const scope = { personId, storeId: tx.storeId, canvasId };
          const operation = find(scope, id);
          if (operation?.status === "pending") {
            cancel(scope, id);
          } else if (operation === undefined) {
            if (tx.readCanvas() === null) {
              return null;
            }
            const at = now();
            // A delayed begin may reach the server after this cancellation.
            db.insert(operations)
              .values({
                ...scope,
                id,
                baseManifest: { graph: "", listing: "", histories: {} },
                expectedRows: 0,
                status: "cancelled",
                beganAt: at,
                expiresAt: at,
              })
              .run();
          }
          return reply(scope, id);
        })?.value ?? null
      );
    },
  };
}
