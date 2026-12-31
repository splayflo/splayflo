import {
  type CanvasMutation,
  hasLedgerEntries,
  isSameJson,
  sharedCanvasRevision,
} from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { type AgentActivityEvent, hasGenerationGuard } from "@splayflo/wire";
import { and, eq, isNotNull, lte } from "drizzle-orm";
import {
  generationTargets,
  museAgentActivity,
  museAgentEditReceipts,
  museAgentPromptMutations,
  museAgentWires,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { EventHub } from "@/domains/muse/events/createEventHub";
import { agentChatBlocks, selectedAgentOutputs } from "./agentOutput";
import { agentSelectChoices } from "./agentSelectChoices";
import type { createAgentAccess } from "./createAgentAccess";
import { AgentGraphEditError } from "./graph/AgentGraphEditError";
import { isAgentGraphInverse } from "./graph/agentGraphValidation";
import { applyAgentGraphInverse } from "./graph/applyAgentGraphInverse";
import {
  dataOf,
  historyRevision,
  identityOf,
  nodesOf,
} from "./graph/graphState";
import {
  captureSelectionInverse,
  isSelectionInverse,
  undoSelection,
} from "./graph/selectionInverse";
import { stageAgentGraphEdits } from "./graph/stageAgentGraphEdits";
import type {
  AgentGraphIdentity,
  AgentGraphOperation,
  AgentPromptChange,
} from "./graph/types";
import type {
  AgentActivity,
  AgentActivityCursor,
  AgentActor,
  AgentAnnouncer,
  AgentCanvasRead,
  AgentCanvasScope,
  AgentHandoff,
} from "./types";

const UNDO_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const refused = (code: string) => ({ kind: "refused", code });

function graphRefusal(error: AgentGraphEditError) {
  return {
    kind: "refused",
    code: error.code,
    operation: error.operation,
    message: error.message,
    ...error.details,
  };
}

function ownerActivity(entry: AgentActivity) {
  return {
    changeId: entry.id,
    at: entry.createdAt,
    agentId: entry.agentId,
    label: entry.label,
    summary: entry.summary,
    focus: entry.focus,
    undoDeadline: entry.undoDeadline,
    undoState: entry.undoState,
    supersededWires: entry.supersededWires,
    removing: isSelectionInverse(entry.inverse)
      ? entry.inverse.removing
      : isAgentGraphInverse(entry.inverse)
        ? entry.inverse.nodes.map(({ node }) => ({
            nodeId: node.id,
            incarnation: node.incarnation,
          }))
        : [],
  };
}

/** Atomically commits typed edits, private Undo, receipts and the scoped feed. */
export function createAgentEdits(deps: {
  turns: import("./createChatTurnStore").ChatTurnStore;
  db: AppDatabase;
  access: ReturnType<typeof createAgentAccess>;
  world: string;
  now: () => number;
  announce: AgentAnnouncer;
  announceActivity: EventHub["announceAgentActivity"];
}) {
  const { db, access, world, now, announce, announceActivity } = deps;
  const activity = museAgentActivity;
  const receipts = museAgentEditReceipts;
  const activeChats = new Map<
    string,
    {
      id: string;
      personId: string;
      canvasId: string;
      node: string;
      controller: AbortController;
      text: string;
    }
  >();
  function busy(
    personId: string,
    canvasId: string,
    tx: CanvasMutation,
    node?: string
  ) {
    if (
      deps.turns.running(personId, canvasId, node) ||
      deps.turns.awaitingDelivery(personId, canvasId, node, (id) =>
        tx.readHistory("chat", id)
      ) ||
      [...activeChats.values()].some(
        (t) =>
          t.personId === personId &&
          t.canvasId === canvasId &&
          (node === undefined || t.node === node)
      )
    ) {
      return true;
    }
    return (
      db
        .select({ id: generationTargets.activeBatchId })
        .from(generationTargets)
        .where(
          and(
            eq(generationTargets.personId, personId),
            eq(generationTargets.world, world),
            eq(generationTargets.canvasId, canvasId),
            node === undefined ? undefined : eq(generationTargets.nodeId, node),
            isNotNull(generationTargets.activeBatchId)
          )
        )
        .get() !== undefined
    );
  }

  const activityScope = (scope: AgentCanvasScope) =>
    and(
      eq(activity.personId, scope.personId),
      eq(activity.storeId, scope.storeId),
      eq(activity.canvasId, scope.canvasId)
    );
  const editReceipt = (
    scope: AgentCanvasScope,
    grantId: string,
    requestId: string
  ) =>
    db
      .select()
      .from(receipts)
      .where(
        and(
          eq(receipts.personId, scope.personId),
          eq(receipts.storeId, scope.storeId),
          eq(receipts.canvasId, scope.canvasId),
          eq(receipts.grantId, grantId),
          eq(receipts.requestId, requestId)
        )
      )
      .get();

  function recordPrompts(
    scope: AgentCanvasScope,
    changeId: string,
    kind: "edit" | "undo",
    changes: AgentPromptChange[],
    at: number
  ) {
    for (const change of changes) {
      if (change.beforeRevision !== change.afterRevision) {
        db.insert(museAgentPromptMutations)
          .values({
            ...scope,
            changeId,
            kind,
            nodeId: change.node.id,
            incarnationClient: change.node.incarnation.client,
            incarnationClock: change.node.incarnation.clock,
            field: change.field,
            beforeRevision: change.beforeRevision,
            afterRevision: change.afterRevision,
            before: change.before,
            after: change.after,
            recordedAt: at,
          })
          .run();
      }
    }
  }

  function protectedRun(
    personId: string,
    canvasId: string,
    target: AgentGraphIdentity,
    tx: CanvasMutation,
    doc: Y.Doc
  ) {
    const node: unknown = nodesOf(doc).get(target.id);
    const data: unknown = node instanceof Y.Map ? dataOf(node)?.toJSON() : null;
    if (
      typeof data === "object" &&
      data !== null &&
      hasLedgerEntries(
        Object.fromEntries(Object.entries(data)),
        hasGenerationGuard
      )
    ) {
      return true;
    }
    return busy(personId, canvasId, tx, target.id);
  }

  function expireInverses(scope: AgentCanvasScope, at: number) {
    db.update(activity)
      .set({ inverse: null, undoState: "expired" })
      .where(
        and(
          activityScope(scope),
          eq(activity.undoState, "available"),
          lte(activity.undoDeadline, at)
        )
      )
      .run();
  }

  return {
    activeChats,
    turns: deps.turns,
    busy,
    trackSelection(
      ctx: AgentCanvasRead,
      summary: string,
      mutate: () => Record<string, unknown>
    ): Record<string, unknown> {
      const snapshot = captureSelectionInverse(ctx.graph.doc);
      try {
        const outcome = mutate();
        if (outcome.kind === "refused") {
          return outcome;
        }
        const inverse = snapshot.finish(ctx.tx);
        if (!inverse) {
          return outcome;
        }
        const scope = {
          personId: ctx.canvas.personId,
          storeId: ctx.canvas.storeId,
          canvasId: ctx.canvas.canvasId,
        };
        const focusIds = new Set([
          ...inverse.neighbors,
          ...inverse.changes.filter((c) => c.area === "nodes").map((c) => c.id),
        ]);
        const focus = [...focusIds].flatMap((id) => {
          const target = identityOf(id, nodesOf(ctx.graph.doc).get(id));
          return target
            ? [{ nodeId: id, incarnation: target.incarnation }]
            : [];
        });
        const changeId = crypto.randomUUID(),
          at = now();
        db.insert(activity)
          .values({
            ...scope,
            id: changeId,
            sharingRevision: ctx.canvas.sharingRevision,
            agentId: ctx.connection.id,
            label: ctx.connection.label,
            summary,
            focus,
            inverse,
            undoDeadline: at + UNDO_WINDOW_MS,
            createdAt: at,
          })
          .run();
        for (const c of inverse.changes.filter(
          (c) => c.area === "edges" && c.before === null
        )) {
          const edge = identityOf(
            c.id,
            ctx.graph.doc.getMap("edges").get(c.id)
          );
          if (edge) {
            db.insert(museAgentWires)
              .values({
                ...scope,
                wireId: c.id,
                incarnationClient: edge.incarnation.client,
                incarnationClock: edge.incarnation.clock,
                changeId,
              })
              .run();
          }
        }
        access.store.appendFeed(scope, "edit", at, { changeId });
        queueMicrotask(() => {
          if (access.store.activityById(scope, changeId)) {
            announceActivity(scope.personId, {
              storeId: scope.storeId,
              canvasId: scope.canvasId,
              changeId,
              action: "edit",
            });
          }
        });
        return { ...outcome, changeId };
      } finally {
        snapshot.close();
      }
    },
    apply(
      actor: AgentActor,
      canvasId: string,
      grantId: string,
      input: {
        requestId: string;
        sharingRevision: number;
        operations: readonly AgentGraphOperation[];
      },
      handleSharingRevision = input.sharingRevision,
      resolveUpload?: (token: string) => unknown
    ) {
      const notifications: AgentActivityEvent[] = [];
      const result = access.withAuthority(
        actor,
        canvasId,
        { grantId, role: "edit" },
        (context) => {
          const { tx, graph, grant, canvas, connection } = context;
          const scope = {
            personId: actor.personId,
            storeId: tx.storeId,
            canvasId,
          };
          const fingerprint = sharedCanvasRevision(input.operations);
          const receipt = editReceipt(scope, grant.id, input.requestId);
          if (receipt !== undefined) {
            return receipt.fingerprint === fingerprint &&
              receipt.sharingRevision === input.sharingRevision
              ? receipt.outcome
              : refused("request_reused");
          }
          if (
            canvas.sharingRevision !== input.sharingRevision ||
            canvas.sharingRevision !== handleSharingRevision
          ) {
            return refused("stale_sharing_revision");
          }
          const at = now();
          let staged: ReturnType<typeof stageAgentGraphEdits>;
          try {
            staged = stageAgentGraphEdits({
              doc: graph.doc,
              canvasId,
              operations: input.operations,
              now: at,
              extended: connection.canvasOperations && connection.libraryAccess,
              resolveUpload,
              selectPicks: (doc, id, keys) => {
                const picks = agentSelectChoices(
                  { ...context, graph: { ...graph, doc } },
                  id
                );
                const choices = new Map(picks.map((p) => [p.socketKey, p]));
                return keys.flatMap((k) => {
                  const p = choices.get(k);
                  return p ? [p] : [];
                });
              },
              dynamicSource: (id, handle, doc) =>
                handle.startsWith("chat-prompt:")
                  ? agentChatBlocks(context, id).some(
                      (b) => b.handle === handle
                    )
                  : selectedAgentOutputs(
                      { ...context, graph: { ...graph, doc } },
                      id
                    ).some((p) => p.handle === handle),
            });
          } catch (error) {
            if (error instanceof AgentGraphEditError) {
              return graphRefusal(error);
            }
            throw error;
          }
          if (!tx.writeCanvas(at)) {
            throw new Error("Could not commit an agent canvas draft");
          }
          for (const history of staged.historyWrites) {
            if (!tx.writeTextHistory(history.nodeId, history)) {
              throw new Error("Could not seed the agent Note History");
            }
          }
          const changeId = crypto.randomUUID();
          const focus = staged.affectedNodeIds.flatMap((id) => {
            const identity = identityOf(id, nodesOf(graph.doc).get(id));
            return identity === null
              ? []
              : [{ nodeId: id, incarnation: identity.incarnation }];
          });
          const summary = staged.summary.join(". ");
          db.insert(activity)
            .values({
              ...scope,
              id: changeId,
              sharingRevision: input.sharingRevision,
              agentId: connection.id,
              label: connection.label,
              summary,
              focus,
              inverse: staged.inverse,
              undoDeadline: at + UNDO_WINDOW_MS,
              createdAt: at,
            })
            .run();
          for (const wire of staged.createdWires) {
            db.insert(museAgentWires)
              .values({
                ...scope,
                wireId: wire.id,
                incarnationClient: wire.incarnation.client,
                incarnationClock: wire.incarnation.clock,
                changeId,
              })
              .run();
          }
          recordPrompts(scope, changeId, "edit", staged.promptChanges, at);
          const outcome = {
            kind: "applied",
            changeId,
            sharingRevision: input.sharingRevision,
            createdNodes: staged.createdNodes,
            createdWires: staged.createdWires,
            summary,
          };
          access.persistReceiptGrant(grant);
          db.insert(receipts)
            .values({
              ...scope,
              grantId: grant.id,
              requestId: input.requestId,
              sharingRevision: input.sharingRevision,
              fingerprint,
              outcome,
            })
            .run();
          access.store.appendFeed(scope, "edit", at, { changeId });
          notifications.push({
            storeId: scope.storeId,
            canvasId,
            changeId,
            action: "edit",
          });
          return outcome;
        }
      );
      for (const event of result?.events ?? []) {
        announce(event);
      }
      for (const notification of notifications) {
        announceActivity(actor.personId, notification);
      }
      return result?.value ?? refused("unavailable");
    },
    activity(personId: string, canvasId: string, cursor?: AgentActivityCursor) {
      return access.withOwner(personId, canvasId, (tx) => {
        if (tx.readCanvas() === null) {
          return null;
        }
        const scope = { personId, storeId: tx.storeId, canvasId };
        expireInverses(scope, now());
        const page = access.store.canvasActivity(scope, cursor);
        return {
          entries: page.entries.map(ownerActivity),
          nextCursor: page.nextCursor,
        };
      });
    },
    activityById(personId: string, canvasId: string, changeId: string) {
      return access.withOwner(personId, canvasId, (tx) => {
        if (tx.readCanvas() === null) {
          return null;
        }
        const scope = { personId, storeId: tx.storeId, canvasId };
        expireInverses(scope, now());
        const entry = access.store.activityById(scope, changeId);
        return entry === undefined ? null : ownerActivity(entry);
      });
    },
    undo(
      personId: string,
      canvasId: string,
      changeId: string,
      removing: readonly AgentHandoff[]
    ) {
      const notifications: AgentActivityEvent[] = [];
      const result = access.mutateOwner(personId, canvasId, (tx) => {
        const graph = tx.readCanvas();
        if (graph === null) {
          return refused("unavailable");
        }
        const scope = { personId, storeId: tx.storeId, canvasId };
        const state = access.store.canvas(scope);
        const key = and(activityScope(scope), eq(activity.id, changeId));
        const entry = access.store.activityById(scope, changeId);
        if (entry?.undoState === "undone") {
          return { kind: "undone" };
        }
        if (
          entry === undefined ||
          state?.retiredAt !== null ||
          entry.sharingRevision !== state.sharingRevision ||
          entry.undoState !== "available" ||
          access.store.pendingReplacement(scope, now()) !== undefined
        ) {
          return refused("undo_unavailable");
        }
        const at = now();
        if (entry.undoDeadline <= at) {
          expireInverses(scope, at);
          return refused("undo_expired");
        }
        if (
          !(
            isSelectionInverse(entry.inverse) ||
            isAgentGraphInverse(entry.inverse)
          )
        ) {
          throw new Error("Invalid stored agent Undo");
        }
        const expected = isSelectionInverse(entry.inverse)
          ? [...entry.inverse.removing]
          : entry.inverse.nodes.map(({ node }) => ({
              nodeId: node.id,
              incarnation: node.incarnation,
            }));
        const byId = (a: AgentHandoff, b: AgentHandoff) =>
          a.nodeId < b.nodeId ? -1 : a.nodeId > b.nodeId ? 1 : 0;
        if (!isSameJson([...removing].sort(byId), expected.sort(byId))) {
          return refused("targets_changed");
        }
        let undone: ReturnType<typeof applyAgentGraphInverse>;
        try {
          if (isSelectionInverse(entry.inverse)) {
            if (
              entry.inverse.removing.some((n) =>
                protectedRun(
                  personId,
                  canvasId,
                  { id: n.nodeId, incarnation: n.incarnation },
                  tx,
                  graph.doc
                )
              )
            ) {
              return refused("protected_run");
            }
            undoSelection(graph.doc, tx, entry.inverse);
            undone = {
              removedWires: [],
              restoredWires: [],
              affectedNodeIds: [],
              promptChanges: [],
            };
          } else {
            undone = applyAgentGraphInverse({
              doc: graph.doc,
              inverse: entry.inverse,
              checkNode(target) {
                const { id } = target.node;
                const kind =
                  target.kind === "note" || target.kind === "textEditor"
                    ? "text"
                    : target.kind === "chat"
                      ? "chat"
                      : "llm";
                return (
                  historyRevision(tx.readHistory(kind, id)) ===
                    target.historyRevision &&
                  !protectedRun(personId, canvasId, target.node, tx, graph.doc)
                );
              },
            });
          }
        } catch (error) {
          if (error instanceof AgentGraphEditError) {
            return graphRefusal(error);
          }
          throw error;
        }
        if (!tx.writeCanvas(at)) {
          throw new Error("Could not commit an agent Undo");
        }
        db.update(activity)
          .set({ inverse: null, undoState: "undone" })
          .where(key)
          .run();
        recordPrompts(scope, changeId, "undo", undone.promptChanges, at);
        access.store.appendFeed(scope, "undo", at, { changeId });
        notifications.push({
          storeId: scope.storeId,
          canvasId,
          changeId,
          action: "undo",
        });
        return { kind: "undone" };
      });
      for (const event of result?.events ?? []) {
        announce(event);
      }
      for (const notification of notifications) {
        announceActivity(personId, notification);
      }
      return result?.value ?? refused("unavailable");
    },
  };
}
