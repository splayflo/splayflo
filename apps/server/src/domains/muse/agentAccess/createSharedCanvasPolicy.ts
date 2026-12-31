import type { SharedCanvasCommit, SharedCanvasPolicy } from "@splayflo/sync";

import { and, eq, isNull, like, ne, or, sql } from "drizzle-orm";
import {
  museAgentActivity,
  museAgentCanvases,
  museAgentEditReceipts,
  museAgentFeed,
  museAgentGrants,
  museAgentManagementReceipts,
  museAgentPromptMutations,
  museAgentReplacementRows,
  museAgentReplacements,
  museAgentWires,
  museChatTurns,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { createAgentAccessStore } from "./createAgentAccessStore";
import { agentPromptField, catalogSingle } from "./graph/agentCatalog";
import { isAgentGraphInverse } from "./graph/agentGraphValidation";
import {
  inputRevision,
  nodesOf,
  readAgentWires,
  revisionOf,
  wiresOf,
  yRevision,
} from "./graph/graphState";
import type { AgentGraphInverse, AgentWire } from "./graph/types";
import type { AgentCanvasScope } from "./types";

type BoundTable = Pick<
  | typeof museChatTurns
  | typeof museAgentCanvases
  | typeof museAgentGrants
  | typeof museAgentActivity
  | typeof museAgentEditReceipts
  | typeof museAgentFeed
  | typeof museAgentPromptMutations
  | typeof museAgentWires
  | typeof museAgentReplacements
  | typeof museAgentReplacementRows,
  "personId" | "storeId" | "canvasId"
>;

function scoped(table: BoundTable, scope: AgentCanvasScope) {
  return and(
    eq(table.personId, scope.personId),
    eq(table.storeId, scope.storeId),
    eq(table.canvasId, scope.canvasId)
  );
}

function wireKey(wireId: string, client: number, clock: number) {
  return JSON.stringify([wireId, client, clock]);
}

function wireIdentity(wire: AgentWire): string {
  return wireKey(wire.id, wire.incarnation.client, wire.incarnation.clock);
}

/** Rebase a guard only if the committed revision proves its reconstructed input. */
function omitSupersededWires(
  inverse: AgentGraphInverse,
  doc: Parameters<typeof readAgentWires>[0],
  current: AgentWire[],
  superseded: AgentWire[],
  competitors: Set<string>
): AgentGraphInverse {
  const removed = new Set(superseded.map(wireIdentity));
  const expectedWires = new Map(
    inverse.added
      .filter(({ wire }) => removed.has(wireIdentity(wire)))
      .map(({ wire }) => [wireIdentity(wire), wire])
  );
  // The competing human wires remain in the document and fail any guard
  // that depends on their slot or endpoints. Exclude them only for the proof.
  const before = current
    .filter((wire) => !competitors.has(wireIdentity(wire)))
    .map((wire) => expectedWires.get(wireIdentity(wire)) ?? wire);
  const after = before.filter((wire) => !removed.has(wireIdentity(wire)));
  const rebaseInput = (expected: string, target: string, handle: string) =>
    inputRevision(before, target, handle) === expected
      ? inputRevision(after, target, handle)
      : expected;
  return {
    ...inverse,
    nodes: inverse.nodes.map((target) => {
      const { id } = target.node;
      const fields = yRevision(nodesOf(doc).get(id));
      const incident = (wire: AgentWire) =>
        wire.source === id || wire.target === id;
      const expected = revisionOf([fields, before.filter(incident)]);
      return target.revision === expected
        ? { ...target, revision: revisionOf([fields, after.filter(incident)]) }
        : target;
    }),
    prompts: inverse.prompts.map((prompt) => ({
      ...prompt,
      inputRevision: rebaseInput(
        prompt.inputRevision,
        prompt.node.id,
        agentPromptField(
          nodesOf(doc).get(prompt.node.id)?.get("type"),
          prompt.field
        ).handle
      ),
    })),
    added: inverse.added.filter(({ wire }) => !removed.has(wireIdentity(wire))),
    removed: inverse.removed.map((entry) => ({
      ...entry,
      inputRevision: rebaseInput(
        entry.inputRevision,
        entry.wire.target,
        entry.wire.targetHandle ?? ""
      ),
    })),
  };
}

/** Provides per-canvas native admission and observes commits before fan-out. */
export function createSharedCanvasPolicy(deps: {
  db: AppDatabase;
  now: () => number;
  allowNewEligibility?: boolean;
}): SharedCanvasPolicy {
  const { db, now } = deps;
  const store = createAgentAccessStore(db);

  function reconcileWires(
    scope: AgentCanvasScope,
    change: SharedCanvasCommit,
    at: number
  ) {
    const records = db
      .select()
      .from(museAgentWires)
      .where(scoped(museAgentWires, scope))
      .all();
    if (records.length === 0) {
      return;
    }
    const current = change.mutation.readCanvas();
    if (current === null) {
      return;
    }
    const owned = new Map(
      records.map((wire) => [
        wireKey(wire.wireId, wire.incarnationClient, wire.incarnationClock),
        wire.changeId,
      ])
    );
    const slots = new Map<
      string,
      { human: AgentWire[]; agent: { wire: AgentWire; changeId: string }[] }
    >();
    const edges = readAgentWires(current.doc);
    for (const wire of edges) {
      const { target, targetHandle } = wire;
      if (
        !catalogSingle(
          nodesOf(current.doc).get(target)?.get("type"),
          targetHandle
        )
      ) {
        continue;
      }
      const key = JSON.stringify([target, targetHandle]);
      const slot = slots.get(key) ?? { human: [], agent: [] };
      const changeId = owned.get(wireIdentity(wire));
      if (changeId === undefined) {
        slot.human.push(wire);
      } else {
        slot.agent.push({ wire, changeId });
      }
      slots.set(key, slot);
    }
    const superseded = new Map<
      string,
      { wires: AgentWire[]; competitors: Set<string> }
    >();
    for (const { human, agent } of slots.values()) {
      if (human.length > 0) {
        for (const { wire, changeId } of agent) {
          wiresOf(current.doc).delete(wire.id);
          const batch = superseded.get(changeId) ?? {
            wires: [],
            competitors: new Set<string>(),
          };
          batch.wires.push(wire);
          for (const competitor of human) {
            batch.competitors.add(wireIdentity(competitor));
          }
          superseded.set(changeId, batch);
        }
      }
    }
    if (superseded.size === 0) {
      return;
    }
    if (!change.mutation.writeCanvas(at)) {
      throw new Error(
        "Could not reconcile an agent wire against the native canvas"
      );
    }
    for (const [changeId, { wires, competitors }] of superseded) {
      const entry = store.activityById(scope, changeId);
      if (entry !== undefined) {
        const supersededWires = [
          ...new Set([...entry.supersededWires, ...wires.map(({ id }) => id)]),
        ];
        let { inverse, undoState } = entry;
        if (undoState === "available" && isAgentGraphInverse(inverse)) {
          const remaining = omitSupersededWires(
            inverse,
            current.doc,
            edges,
            wires,
            competitors
          );
          const hasEffects = [
            remaining.nodes,
            remaining.prompts,
            remaining.added,
            remaining.removed,
          ].some(({ length }) => length > 0);
          inverse = hasEffects ? remaining : null;
          undoState = hasEffects ? "available" : "superseded";
        }
        db.update(museAgentActivity)
          .set({ supersededWires, inverse, undoState })
          .where(
            and(
              scoped(museAgentActivity, scope),
              eq(museAgentActivity.id, changeId)
            )
          )
          .run();
      }
      store.appendFeed(scope, "superseded", at, { changeId });
    }
  }

  return {
    acceptNative({
      personId,
      storeId,
      canvasIds,
      replacedListCanvasIds,
      parsed,
      origin,
      pending,
      freshCanvas,
    }) {
      if (parsed.kind === "list" && pending) {
        // An unresolved list update has no reliable target until its missing
        // dependency integrates. Never queue it behind a fenced canvas.
        const fenced = db
          .select({ canvasId: museAgentCanvases.canvasId })
          .from(museAgentCanvases)
          .where(
            and(
              eq(museAgentCanvases.personId, personId),
              eq(museAgentCanvases.storeId, storeId),
              ne(museAgentCanvases.eligibility, "library_view")
            )
          )
          .limit(1)
          .get();
        if (fenced !== undefined) {
          return false;
        }
      }
      for (const canvasId of canvasIds) {
        const scope = { personId, storeId, canvasId };
        const state = store.canvas(scope);
        if (
          store.pendingReplacement(scope, now()) !== undefined ||
          (state !== undefined &&
            state.eligibility !== "library_view" &&
            (origin === undefined ||
              origin === "new_adoption" ||
              pending ||
              replacedListCanvasIds.includes(canvasId)))
        ) {
          return false;
        }
      }
      if (
        deps.allowNewEligibility !== false &&
        parsed.kind === "canvas" &&
        freshCanvas &&
        !pending
      ) {
        const standing = store.ownerStanding(personId);
        if (standing?.kind === "person" && standing.banned !== true) {
          db.insert(museAgentCanvases)
            .values({
              personId,
              storeId,
              canvasId: parsed.canvasId,
              eligibility: "eligible",
            })
            .onConflictDoNothing()
            .run();
        }
      }
      return true;
    },
    verifyRestoreAudience({ personId, storeId, canvasId, audienceRevision }) {
      const scope = { personId, storeId, canvasId };
      if (store.pendingReplacement(scope, now()) !== undefined) {
        return false;
      }
      const state = store.canvas(scope);
      const library = store.libraryAudience(scope);
      if (audienceRevision !== undefined) {
        return (
          audienceRevision === (state?.audienceRevision ?? 0) + library.revision
        );
      }
      return library.active === 0 && !store.hasCanvasOnlyGrant(scope);
    },
    commit(change) {
      const { personId, canvasId, mutation, changes, origin } = change;
      const scope = { personId, storeId: mutation.storeId, canvasId };
      const at = now();
      if (changes.has("deleted")) {
        db.update(museAgentCanvases)
          .set({ retiredAt: at })
          .where(scoped(museAgentCanvases, scope))
          .run();
        db.update(museAgentGrants)
          .set({
            revokedAt: at,
            selection: [],
            revision: sql`${museAgentGrants.revision} + 1`,
          })
          .where(
            and(
              scoped(museAgentGrants, scope),
              isNull(museAgentGrants.revokedAt)
            )
          )
          .run();
        db.update(museAgentReplacements)
          .set({ status: "cancelled" })
          .where(
            and(
              scoped(museAgentReplacements, scope),
              eq(museAgentReplacements.status, "pending")
            )
          )
          .run();
        db.delete(museAgentReplacementRows)
          .where(scoped(museAgentReplacementRows, scope))
          .run();
        return;
      }
      const current =
        store.canvas(scope) ??
        (origin === "restore" && store.libraryAudience(scope).active > 0
          ? store.trackLibraryView(scope)
          : undefined);
      if (current === undefined || current.retiredAt !== null) {
        return;
      }
      if (origin === "restore") {
        store.invalidateCanvasEdits(scope);
        store.appendFeed(scope, "restore", at);
        return;
      }
      for (const kind of changes) {
        if (kind !== "deleted") {
          store.appendFeed(scope, kind, at);
        }
      }
      if (origin === "native" && changes.has("canvas")) {
        reconcileWires(scope, change, at);
      }
    },
    purge(scope) {
      db.delete(museChatTurns).where(scoped(museChatTurns, scope)).run();
      db.delete(museAgentWires).where(scoped(museAgentWires, scope)).run();
      db.delete(museAgentPromptMutations)
        .where(scoped(museAgentPromptMutations, scope))
        .run();
      db.delete(museAgentEditReceipts)
        .where(scoped(museAgentEditReceipts, scope))
        .run();
      db.delete(museAgentFeed).where(scoped(museAgentFeed, scope)).run();
      db.delete(museAgentGrants).where(scoped(museAgentGrants, scope)).run();
      db.delete(museAgentActivity)
        .where(scoped(museAgentActivity, scope))
        .run();
      db.delete(museAgentReplacementRows)
        .where(scoped(museAgentReplacementRows, scope))
        .run();
      db.delete(museAgentReplacements)
        .where(scoped(museAgentReplacements, scope))
        .run();
      const target = museAgentManagementReceipts.target;
      // Clipboard receipt targets are namespace:connection-id:canvas-id. A canvas id can contain colons.
      const qualified = sql`substr(${target},instr(${target},':')+1)`;
      const clipboardCanvas = sql`substr(${qualified},instr(${qualified},':')+1)`;
      db.delete(museAgentManagementReceipts)
        .where(
          and(
            eq(museAgentManagementReceipts.personId, scope.personId),
            eq(museAgentManagementReceipts.storeId, scope.storeId),
            or(
              eq(target, `canvas:${scope.canvasId}`),
              and(
                or(
                  like(target, "clipboard:%"),
                  like(target, "clipboard-edit:%")
                ),
                eq(clipboardCanvas, scope.canvasId)
              )
            )
          )
        )
        .run();
      db.delete(museAgentCanvases)
        .where(scoped(museAgentCanvases, scope))
        .run();
    },
  };
}
