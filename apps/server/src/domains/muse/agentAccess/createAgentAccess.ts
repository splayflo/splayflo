import {
  CANVAS_NODES,
  type CanvasMutation,
  deletedVersionsReply,
  isCanvasId,
  isSameJson,
  readNodeIncarnation,
  type SyncCore,
  sharedCanvasRevision,
  sharedSelectionHistoryRevision,
  versionsReply,
} from "@splayflo/sync";
import type { AppDatabase } from "@/core/db/types";
import { createAgentAccessStore } from "./createAgentAccessStore";
import type {
  AgentActor,
  AgentCanvasRead,
  AgentCanvasState,
  AgentConnection,
  AgentGrant,
  AgentGrantChange,
  AgentHandoff,
  AgentSharingRefusal,
  AgentSharingSetup,
} from "./types";

type KnownCanvas = NonNullable<ReturnType<CanvasMutation["readCanvas"]>>;

const unavailable: AgentSharingRefusal = {
  kind: "refused",
  code: "unavailable",
};
const managementCanvas = (canvasId: string) => `canvas:${canvasId}`;
const managementConnection = (connectionId: string) =>
  `connection:${connectionId}`;
const libraryGrantId = (connectionId: string) => `library:${connectionId}`;

function envelope<T>(value: T): { value: T } {
  if (
    (typeof value === "function" ||
      (typeof value === "object" && value !== null)) &&
    "then" in value &&
    typeof value.then === "function"
  ) {
    throw new Error("Agent access must complete inside the sync transaction");
  }
  return { value };
}

function eligibleSelection(
  tx: CanvasMutation,
  canvas: KnownCanvas,
  selection: readonly AgentHandoff[]
): AgentSharingRefusal | null {
  const seen = new Set<string>();
  const nodes = canvas.doc.getMap(CANVAS_NODES);
  for (const { nodeId, incarnation, historyRevision } of selection) {
    if (
      seen.has(nodeId) ||
      !isSameJson(readNodeIncarnation(nodes.get(nodeId)), incarnation)
    ) {
      return { kind: "refused", code: "stale_selection", nodeId };
    }
    seen.add(nodeId);
    const revision = sharedSelectionHistoryRevision({
      llm: tx.readHistory("llm", nodeId),
      text: tx.readHistory("text", nodeId),
      chat: tx.readHistory("chat", nodeId),
    });
    if (revision === null || revision !== historyRevision) {
      return { kind: "refused", code: "unconfirmed_history", nodeId };
    }
  }
  return null;
}

/** Grant authority shares the same transaction as the graph and its revisions. */
export function createAgentAccess(deps: {
  db: AppDatabase;
  core: SyncCore;
  now: () => number;
  setup: AgentSharingSetup;
  editEnabled?: boolean;
  expectedStoreId?: string;
  announce?: (event: import("@splayflo/sync").SyncEvent) => void;
}) {
  const { db, core, now, setup } = deps;
  const store = createAgentAccessStore(db);

  function ownerIsActive(personId: string) {
    const standing = store.ownerStanding(personId);
    return standing?.kind === "person" && standing.banned !== true;
  }

  function mutateOwner<T>(
    personId: string,
    canvasId: string,
    run: (tx: CanvasMutation) => T
  ) {
    if (!isCanvasId(canvasId)) {
      return null;
    }
    const result = core.mutateCanvas(personId, canvasId, (tx) =>
      envelope(
        (deps.expectedStoreId === undefined ||
          deps.expectedStoreId === tx.storeId) &&
          ownerIsActive(personId)
          ? run(tx)
          : null
      )
    );
    return { value: result.value.value, events: result.events };
  }

  function withOwner<T>(
    personId: string,
    canvasId: string,
    run: (tx: CanvasMutation) => T
  ) {
    return mutateOwner(personId, canvasId, run)?.value ?? null;
  }

  function activeConnection(actor: AgentActor, storeId: string) {
    if (
      actor.storeId !== storeId ||
      (actor.credentialExpiresAt !== undefined &&
        actor.credentialExpiresAt <= now())
    ) {
      return null;
    }
    const connection = store.connection(actor);
    // A request can await media or generation inputs after bearer verification.
    // Recheck the exact credential inside the authority transaction.
    return connection?.revokedAt === null &&
      (connection.credentialReference ?? connection.id) ===
        (actor.credentialReference ?? actor.connectionId)
      ? connection
      : null;
  }

  function canvasGrant(
    actor: AgentActor,
    canvasId: string,
    requirements: { grantId?: string; role?: AgentGrant["role"] }
  ) {
    const scope = { ...actor, canvasId };
    const canvas = store.canvas(scope);
    if (canvas?.retiredAt !== null || canvas.eligibility !== "eligible") {
      return null;
    }
    const grant =
      requirements.grantId === undefined
        ? store.latestGrant(scope, actor.connectionId)
        : store.grant(scope, requirements.grantId);
    if (
      grant?.revokedAt !== null ||
      grant.connectionId !== actor.connectionId ||
      (requirements.role === "edit" &&
        (!deps.editEnabled || grant.role !== "edit")) ||
      store.pendingReplacement(scope, now()) !== undefined
    ) {
      return null;
    }
    return { canvas, grant, referenceGrantId: grant.id };
  }

  function libraryRole(
    canvas: AgentCanvasState | undefined
  ): AgentGrant["role"] {
    return canvas?.eligibility === "eligible" && deps.editEnabled
      ? "edit"
      : "view";
  }

  function libraryGrant(
    connection: AgentConnection,
    scope: { personId: string; storeId: string; canvasId: string },
    role: AgentGrant["role"]
  ): AgentGrant {
    const previous = store.latestGrant(scope, connection.id);
    return previous?.revokedAt === null
      ? { ...previous, role }
      : {
          ...scope,
          id: libraryGrantId(connection.id),
          connectionId: connection.id,
          role,
          selection: [],
          revision: (previous?.revision ?? 0) + 1,
          sharedAt: connection.connectedAt,
          revokedAt: null,
        };
  }

  return {
    store,
    editEnabled: deps.editEnabled === true,
    ownerIsActive,
    versionList(actor: AgentActor, ctx: AgentCanvasRead) {
      return {
        kind: "versions",
        audienceRevision:
          ctx.canvas.audienceRevision +
          store.libraryAudience(ctx.canvas).revision,
        ...versionsReply(core.versions(actor.personId, ctx.canvas.canvasId)),
      };
    },
    restoreVersion(
      actor: AgentActor,
      canvasId: string,
      sharingRevision: number,
      versionId: string,
      side: "before" | "copy",
      audienceRevision: number
    ) {
      const outcome = core.restore(
        actor.personId,
        {
          canvasId,
          versionId,
          side,
          audienceRevision,
          device: "Another device",
          stateVector: new Uint8Array([0]),
        },
        () => {
          const canvas = store.canvas({ ...actor, canvasId });
          return (
            this.permissions(actor).expanded &&
            deps.editEnabled === true &&
            canvas?.retiredAt === null &&
            canvas.eligibility === "eligible" &&
            canvas.sharingRevision === sharingRevision
          );
        }
      );
      if (outcome.kind === "refused") {
        return outcome;
      }
      this.announce(outcome.events);
      return { kind: "restored", restoredAt: outcome.restoredAt };
    },
    deleted(actor: AgentActor, id?: string) {
      const allowed = () =>
        this.permissions(actor).expanded && deps.editEnabled === true;
      if (!allowed()) {
        return unavailable;
      }
      if (!id) {
        return {
          kind: "deleted",
          ...deletedVersionsReply(core.deletedVersions(actor.personId)),
        };
      }
      const outcome = core.restoreAsNew(
        actor.personId,
        { canvasId: id },
        allowed,
        (canvasId, storeId) =>
          store.registerNewCanvas({
            personId: actor.personId,
            canvasId,
            storeId,
          })
      );
      if (outcome.kind === "refused") {
        return outcome;
      }
      this.announce(outcome.events);
      return {
        kind: "restored",
        canvasId: outcome.canvasId,
        name: outcome.name,
      };
    },
    permissions(actor: AgentActor) {
      const connection = activeConnection(
        actor,
        deps.expectedStoreId ?? actor.storeId
      );
      const expanded =
        ownerIsActive(actor.personId) &&
        connection?.libraryAccess === true &&
        connection.canvasOperations;
      return {
        expanded,
        execution:
          expanded &&
          connection?.execution === true &&
          deps.editEnabled === true,
      };
    },
    // Called inside generation admission's own write transaction, after async media checks.
    executionAllowed(
      actor: AgentActor,
      canvasId: string,
      sharingRevision: number
    ) {
      const connection = activeConnection(
        actor,
        deps.expectedStoreId ?? actor.storeId
      );
      const scope = { ...actor, canvasId };
      const canvas = store.canvas(scope);
      return (
        deps.editEnabled === true &&
        ownerIsActive(actor.personId) &&
        connection?.execution === true &&
        connection.canvasOperations &&
        connection.libraryAccess &&
        canvas?.eligibility === "eligible" &&
        canvas.retiredAt === null &&
        canvas.sharingRevision === sharingRevision &&
        !store.pendingReplacement(scope, now())
      );
    },
    announce(events: import("@splayflo/sync").SyncEvent[]) {
      for (const event of events) {
        deps.announce?.(event);
      }
    },
    createCanvas(actor: AgentActor, title: string, requestId: string) {
      const canvasId = crypto.randomUUID();
      const result = mutateOwner(actor.personId, canvasId, (tx) => {
        const connection = activeConnection(actor, tx.storeId);
        if (
          !(
            deps.editEnabled &&
            connection?.libraryAccess &&
            connection.canvasOperations
          )
        ) {
          return unavailable;
        }
        const key = `create:${actor.connectionId}`;
        const fingerprint = sharedCanvasRevision(title);
        const previous = store.management(actor, key, requestId);
        if (previous) {
          return previous.fingerprint === fingerprint &&
            typeof previous.outcome === "string"
            ? previous.outcome
            : { kind: "refused", code: "request_reused" };
        }
        const at = now();
        if (!tx.createCanvas(title, at)) {
          throw new Error("Could not allocate a canvas");
        }
        store.registerNewCanvas({ ...actor, canvasId });
        store.writeManagement(actor, key, requestId, fingerprint, canvasId, at);
        return canvasId;
      });
      if (result) {
        this.announce(result.events);
      }
      return result?.value ?? unavailable;
    },
    withOwner,
    mutateOwner,
    persistReceiptGrant(grant: AgentGrant) {
      if (
        grant.id === libraryGrantId(grant.connectionId) &&
        store.grant(grant, grant.id) === undefined
      ) {
        store.writeGrant(grant);
      }
    },
    sharedListings(actor: AgentActor) {
      return core.readCanvasDirectory(actor.personId, (storeId, listing) => {
        if (
          (deps.expectedStoreId !== undefined &&
            deps.expectedStoreId !== storeId) ||
          !ownerIsActive(actor.personId)
        ) {
          return null;
        }
        const connection = activeConnection(actor, storeId);
        if (connection === null) {
          return null;
        }
        if (connection.libraryAccess) {
          const states = new Map(
            store.canvasStates(actor).map((canvas) => [canvas.canvasId, canvas])
          );
          const pending = store.pendingReplacementIds(actor, now());
          const entries = [...listing()].flatMap(([canvasId, entry]) => {
            const canvas = states.get(canvasId);
            return (canvas?.retiredAt ?? null) === null &&
              !pending.has(canvasId)
              ? [
                  {
                    canvasId,
                    grantId: libraryGrantId(connection.id),
                    role: libraryRole(canvas),
                    sharingRevision: canvas?.sharingRevision ?? 1,
                    ...entry,
                  },
                ]
              : [];
          });
          return { libraryAccess: true, entries };
        }
        const grants = store.discoverableGrants(actor, now());
        const entries = listing(grants.map(({ canvasId }) => canvasId));
        return {
          libraryAccess: false,
          entries: grants.flatMap((grant) => {
            const entry = entries.get(grant.canvasId);
            return entry ? [{ ...grant, ...entry }] : [];
          }),
        };
      });
    },
    /** The caller does its projection or edit inside the same authority check. */
    withAuthority<T>(
      actor: AgentActor,
      canvasId: string,
      requirements: { grantId?: string; role?: AgentGrant["role"] },
      run: (context: AgentCanvasRead) => T
    ) {
      if (!isCanvasId(canvasId)) {
        return null;
      }
      const result = mutateOwner(actor.personId, canvasId, (tx) => {
        const connection = activeConnection(actor, tx.storeId);
        if (connection === null) {
          return null;
        }
        const referenceGrantId = libraryGrantId(connection.id);
        if (
          connection.libraryAccess &&
          (requirements.grantId === undefined ||
            requirements.grantId === referenceGrantId)
        ) {
          const scope = {
            personId: actor.personId,
            storeId: tx.storeId,
            canvasId,
          };
          const state = store.canvas(scope);
          const role = libraryRole(state);
          if (
            (state?.retiredAt ?? null) !== null ||
            (requirements.role === "edit" && role !== "edit") ||
            store.pendingReplacement(scope, now()) !== undefined
          ) {
            return null;
          }
          const graph = tx.readCanvas();
          if (graph === null) {
            return null;
          }
          // A view tracks native changes without fencing a legacy writer.
          const canvas = state ?? store.trackLibraryView(scope);
          if (canvas === undefined) {
            throw new Error("Could not track the library canvas view");
          }
          return run({
            connection,
            canvas,
            grant: libraryGrant(connection, scope, role),
            referenceGrantId,
            graph,
            tx,
          });
        }
        const authority = canvasGrant(actor, canvasId, requirements);
        if (authority === null) {
          return null;
        }
        const graph = tx.readCanvas();
        return graph === null
          ? null
          : run({ connection, ...authority, graph, tx });
      });
      return result;
    },
    ownerCanvas(personId: string, canvasId: string) {
      return withOwner(personId, canvasId, (tx) => {
        const listing = tx.readCanvasListing();
        if (listing === null) {
          return null;
        }
        const scope = { personId, storeId: tx.storeId, canvasId };
        const canvas = store.canvas(scope);
        if (canvas?.retiredAt != null) {
          return null;
        }
        const connections = store.activeConnections(scope);
        const library = new Set(
          connections
            .filter(({ libraryAccess }) => libraryAccess)
            .map(({ id }) => id)
        );
        const grants = store
          .canvasGrants(scope)
          .filter(({ connectionId }) => !library.has(connectionId));
        const replacement = store.pendingReplacement(scope, now());
        const grantRevisions: Record<string, number> = {};
        for (const grant of grants) {
          if (!Object.hasOwn(grantRevisions, grant.connectionId)) {
            grantRevisions[grant.connectionId] = grant.revision;
          }
        }
        return {
          canvasId,
          storeId: tx.storeId,
          title: listing.title,
          eligibility:
            replacement === undefined
              ? !listing.hasGraph || canvas?.eligibility === "library_view"
                ? "ineligible"
                : (canvas?.eligibility ?? "ineligible")
              : "replacement_pending",
          sharingRevision: canvas?.sharingRevision ?? 1,
          audienceRevision:
            (canvas?.audienceRevision ?? 0) +
            store.libraryAudience(scope).revision,
          connections: connections.map(
            ({ id, label, connectedAt, libraryAccess }) => ({
              id,
              label,
              connectedAt,
              libraryAccess,
            })
          ),
          grants: grants.filter(({ revokedAt }) => revokedAt === null),
          grantRevisions,
          setup,
          editEnabled: deps.editEnabled === true,
        };
      });
    },
    changeGrant(personId: string, canvasId: string, change: AgentGrantChange) {
      return withOwner(personId, canvasId, (tx) => {
        const scope = { personId, storeId: tx.storeId, canvasId };
        const key = managementCanvas(canvasId);
        const fingerprint = sharedCanvasRevision(change);
        const replay = store.management(scope, key, change.requestId);
        if (replay !== undefined) {
          return replay.fingerprint === fingerprint
            ? replay.outcome
            : { kind: "refused", code: "request_reused" };
        }
        const graph = tx.readCanvas();
        const canvas = store.canvas(scope);
        const connection = store.connection({
          ...scope,
          connectionId: change.connectionId,
        });
        if (
          graph === null ||
          connection?.revokedAt !== null ||
          canvas?.retiredAt != null
        ) {
          return unavailable;
        }
        if (connection.libraryAccess) {
          return { kind: "refused", code: "library_access" };
        }
        const previous = store.latestGrant(scope, change.connectionId);
        const active = previous?.revokedAt === null ? previous : null;
        const previousRevision = previous?.revision ?? 0;
        if (previousRevision !== change.expectedRevision) {
          return { kind: "refused", code: "stale_grant" };
        }
        if (change.role === null && active === null) {
          return { kind: "refused", code: "grant_inactive" };
        }
        let selection = active?.selection ?? [];
        if (change.role !== null) {
          if (change.role === "edit" && !deps.editEnabled) {
            return { kind: "refused", code: "edit_unavailable" };
          }
          if (store.pendingReplacement(scope, now()) !== undefined) {
            return { kind: "refused", code: "replacement_pending" };
          }
          if (canvas?.eligibility !== "eligible") {
            return { kind: "refused", code: "enrollment_required" };
          }
          if (change.selection !== undefined) {
            const refusal = eligibleSelection(tx, graph, change.selection);
            if (refusal !== null) {
              return refusal;
            }
            selection = change.selection;
          }
        } else {
          selection = [];
        }
        const at = now();
        const role = change.role ?? active?.role;
        if (role === undefined) {
          throw new Error("Missing role for a grant update");
        }
        const grant: AgentGrant = {
          ...scope,
          id: active?.id ?? crypto.randomUUID(),
          connectionId: change.connectionId,
          role,
          selection,
          revision: previousRevision + 1,
          sharedAt: active?.sharedAt ?? at,
          revokedAt: change.role === null ? at : null,
        };
        store.writeGrant(grant);
        if (active?.role !== change.role) {
          store.bumpAudience(scope);
        }
        if (
          change.role !== null &&
          !isSameJson(active?.selection ?? [], selection)
        ) {
          store.appendFeed(scope, "handoff", at, { grantId: grant.id });
        }
        const result = {
          kind: "saved",
          grant: grant.revokedAt === null ? grant : null,
          revision: grant.revision,
        };
        store.writeManagement(
          scope,
          key,
          change.requestId,
          fingerprint,
          result,
          at
        );
        return result;
      });
    },
    management(personId: string, canvasId: string, requestId: string) {
      return withOwner(
        personId,
        canvasId,
        ({ storeId }) =>
          store.management(
            { personId, storeId },
            managementCanvas(canvasId),
            requestId
          )?.outcome ?? null
      );
    },
    renameConnection(personId: string, connectionId: string, label: string) {
      return withOwner(personId, connectionId, ({ storeId }) =>
        store.renameConnection({ personId, storeId, connectionId }, label)
      );
    },
    enableLibrary(personId: string, connectionId: string) {
      return withOwner(personId, connectionId, ({ storeId }) =>
        store.enableLibrary({ personId, storeId, connectionId }) === undefined
          ? null
          : { kind: "library_enabled" }
      );
    },
    revokeConnection(
      personId: string,
      connectionId: string,
      requestId: string
    ) {
      return withOwner(personId, connectionId, ({ storeId }) => {
        const scope = { personId, storeId, connectionId };
        const key = managementConnection(connectionId);
        const fingerprint = sharedCanvasRevision(key);
        const replay = store.management(scope, key, requestId);
        if (replay !== undefined) {
          return replay.outcome;
        }
        const connection = store.connection(scope);
        if (connection === undefined) {
          return unavailable;
        }
        const at = now();
        if (connection.revokedAt === null) {
          store.revokeConnection(scope, at);
        }
        const result = { kind: "revoked" };
        store.writeManagement(scope, key, requestId, fingerprint, result, at);
        return result;
      });
    },
    connectionManagement(
      personId: string,
      connectionId: string,
      requestId: string
    ) {
      return withOwner(
        personId,
        connectionId,
        ({ storeId }) =>
          store.management(
            { personId, storeId },
            managementConnection(connectionId),
            requestId
          )?.outcome ?? null
      );
    },
  };
}
