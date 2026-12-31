import { and, asc, desc, eq, gt, isNull, sql } from "drizzle-orm";
import {
  allowedEmails,
  museAgentActivity,
  museAgentCanvases,
  museAgentConnections,
  museAgentFeed,
  museAgentGrants,
  museAgentManagementReceipts,
  museAgentReplacements,
  users,
} from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type {
  AgentActivityCursor,
  AgentActor,
  AgentCanvasScope,
  AgentFeedEntry,
  AgentGrant,
} from "./types";

type OwnerStore = Pick<AgentActor, "personId" | "storeId">;

/** Storage for agent authority and its changes. Calls join the sync transaction. */
export function createAgentAccessStore(db: AppDatabase) {
  const canvases = museAgentCanvases;
  const connections = museAgentConnections;
  const grants = museAgentGrants;
  const receipts = museAgentManagementReceipts;
  const replacements = museAgentReplacements;
  const activity = museAgentActivity;

  const canvasKey = (scope: AgentCanvasScope) =>
    and(
      eq(canvases.personId, scope.personId),
      eq(canvases.storeId, scope.storeId),
      eq(canvases.canvasId, scope.canvasId)
    );
  const connectionOwner = (scope: OwnerStore) =>
    and(
      eq(connections.personId, scope.personId),
      eq(connections.storeId, scope.storeId)
    );
  const canvasGrants = (scope: AgentCanvasScope) =>
    and(
      eq(grants.personId, scope.personId),
      eq(grants.storeId, scope.storeId),
      eq(grants.canvasId, scope.canvasId)
    );
  const activityScope = (scope: AgentCanvasScope) =>
    and(
      eq(activity.personId, scope.personId),
      eq(activity.storeId, scope.storeId),
      eq(activity.canvasId, scope.canvasId)
    );
  const managementScope = (
    scope: OwnerStore,
    target: string,
    requestId: string
  ) =>
    and(
      eq(receipts.personId, scope.personId),
      eq(receipts.storeId, scope.storeId),
      eq(receipts.target, target),
      eq(receipts.requestId, requestId)
    );

  return {
    ownerStanding(personId: string) {
      return db
        .select({ kind: allowedEmails.kind, banned: users.banned })
        .from(users)
        .innerJoin(
          allowedEmails,
          sql`lower(${users.email}) = ${allowedEmails.email}`
        )
        .where(eq(users.id, personId))
        .get();
    },
    canvas(scope: AgentCanvasScope) {
      return db.select().from(canvases).where(canvasKey(scope)).get();
    },
    canvasStates(scope: OwnerStore) {
      return db
        .select()
        .from(canvases)
        .where(
          and(
            eq(canvases.personId, scope.personId),
            eq(canvases.storeId, scope.storeId)
          )
        )
        .all();
    },
    registerNewCanvas({ personId, storeId, canvasId }: AgentCanvasScope) {
      db.insert(canvases)
        .values({ personId, storeId, canvasId, eligibility: "eligible" })
        .run();
    },
    trackLibraryView(scope: AgentCanvasScope) {
      return db
        .insert(canvases)
        .values({ ...scope, eligibility: "library_view" })
        .onConflictDoNothing()
        .returning()
        .get();
    },
    enrollCanvas(scope: AgentCanvasScope, enrollmentId: string, at: number) {
      const enrollment = {
        eligibility: "enrolling",
        enrollmentId,
        enrollmentAt: at,
      } satisfies Pick<
        typeof canvases.$inferInsert,
        "eligibility" | "enrollmentId" | "enrollmentAt"
      >;
      db.insert(canvases)
        .values({ ...scope, ...enrollment })
        .onConflictDoUpdate({
          target: [canvases.personId, canvases.storeId, canvases.canvasId],
          set: enrollment,
          setWhere: and(
            eq(canvases.eligibility, "library_view"),
            isNull(canvases.retiredAt)
          ),
        })
        .run();
    },
    connection(actor: AgentActor) {
      return db
        .select()
        .from(connections)
        .where(
          and(connectionOwner(actor), eq(connections.id, actor.connectionId))
        )
        .get();
    },
    activeConnections(scope: OwnerStore) {
      return db
        .select()
        .from(connections)
        .where(and(connectionOwner(scope), isNull(connections.revokedAt)))
        .orderBy(desc(connections.connectedAt), desc(connections.id))
        .all();
    },
    libraryAudience(scope: OwnerStore) {
      // Consents and revocations are permanent within a store. Both advance
      // the restore audience even when no agent has opened this canvas yet.
      return (
        db
          .select({
            revision: sql<number>`count(*) + count(${connections.revokedAt})`,
            active: sql<number>`count(*) - count(${connections.revokedAt})`,
          })
          .from(connections)
          .where(
            and(connectionOwner(scope), eq(connections.libraryAccess, true))
          )
          .get() ?? { revision: 0, active: 0 }
      );
    },
    renameConnection(actor: AgentActor, label: string) {
      return db
        .update(connections)
        .set({ label })
        .where(
          and(
            connectionOwner(actor),
            eq(connections.id, actor.connectionId),
            isNull(connections.revokedAt)
          )
        )
        .returning({ id: connections.id, label: connections.label })
        .get();
    },
    enableLibrary(actor: AgentActor) {
      return db
        .update(connections)
        .set({ libraryAccess: true })
        .where(
          and(
            connectionOwner(actor),
            eq(connections.id, actor.connectionId),
            isNull(connections.revokedAt)
          )
        )
        .returning({ id: connections.id })
        .get();
    },
    discoverableGrants(actor: AgentActor, at: number) {
      return db
        .select({
          canvasId: grants.canvasId,
          grantId: grants.id,
          role: grants.role,
          sharingRevision: canvases.sharingRevision,
        })
        .from(grants)
        .innerJoin(
          canvases,
          and(
            eq(canvases.personId, grants.personId),
            eq(canvases.storeId, grants.storeId),
            eq(canvases.canvasId, grants.canvasId)
          )
        )
        .leftJoin(
          replacements,
          and(
            eq(replacements.personId, grants.personId),
            eq(replacements.storeId, grants.storeId),
            eq(replacements.canvasId, grants.canvasId),
            eq(replacements.status, "pending"),
            gt(replacements.expiresAt, at)
          )
        )
        .where(
          and(
            eq(grants.personId, actor.personId),
            eq(grants.storeId, actor.storeId),
            eq(grants.connectionId, actor.connectionId),
            isNull(grants.revokedAt),
            isNull(canvases.retiredAt),
            eq(canvases.eligibility, "eligible"),
            isNull(replacements.id)
          )
        )
        .orderBy(asc(grants.canvasId))
        .all();
    },
    latestGrant(scope: AgentCanvasScope, connectionId: string) {
      return db
        .select()
        .from(grants)
        .where(and(canvasGrants(scope), eq(grants.connectionId, connectionId)))
        .orderBy(desc(grants.revision))
        .limit(1)
        .get();
    },
    grant(scope: AgentCanvasScope, grantId: string) {
      return db
        .select()
        .from(grants)
        .where(and(canvasGrants(scope), eq(grants.id, grantId)))
        .get();
    },
    canvasGrants(scope: AgentCanvasScope) {
      return db
        .select()
        .from(grants)
        .where(canvasGrants(scope))
        .orderBy(desc(grants.revision))
        .all();
    },
    hasCanvasOnlyGrant(scope: AgentCanvasScope) {
      return (
        db
          .select({ id: grants.id })
          .from(grants)
          .innerJoin(
            connections,
            and(connectionOwner(scope), eq(connections.id, grants.connectionId))
          )
          .where(
            and(
              canvasGrants(scope),
              isNull(grants.revokedAt),
              isNull(connections.revokedAt),
              eq(connections.libraryAccess, false)
            )
          )
          .limit(1)
          .get() !== undefined
      );
    },
    pendingReplacementIds(scope: OwnerStore, activeAt: number) {
      const pending = db
        .select({ canvasId: replacements.canvasId })
        .from(replacements)
        .where(
          and(
            eq(replacements.personId, scope.personId),
            eq(replacements.storeId, scope.storeId),
            eq(replacements.status, "pending"),
            gt(replacements.expiresAt, activeAt)
          )
        )
        .all();
      return new Set(pending.map(({ canvasId }) => canvasId));
    },
    pendingReplacement(scope: AgentCanvasScope, activeAt?: number) {
      return db
        .select()
        .from(replacements)
        .where(
          and(
            eq(replacements.personId, scope.personId),
            eq(replacements.storeId, scope.storeId),
            eq(replacements.canvasId, scope.canvasId),
            eq(replacements.status, "pending"),
            activeAt === undefined
              ? undefined
              : gt(replacements.expiresAt, activeAt)
          )
        )
        .get();
    },
    management(scope: OwnerStore, target: string, requestId: string) {
      return db
        .select()
        .from(receipts)
        .where(managementScope(scope, target, requestId))
        .get();
    },
    writeManagement(
      scope: OwnerStore,
      target: string,
      requestId: string,
      fingerprint: string,
      outcome: unknown,
      recordedAt: number
    ) {
      db.insert(receipts)
        .values({
          ...scope,
          target,
          requestId,
          fingerprint,
          outcome,
          recordedAt,
        })
        .run();
    },
    writeGrant(grant: AgentGrant) {
      db.insert(grants)
        .values(grant)
        .onConflictDoUpdate({
          target: [grants.personId, grants.storeId, grants.canvasId, grants.id],
          set: {
            role: grant.role,
            revision: grant.revision,
            selection: grant.selection,
            revokedAt: grant.revokedAt,
          },
        })
        .run();
    },
    bumpAudience(scope: AgentCanvasScope) {
      db.update(canvases)
        .set({ audienceRevision: sql`${canvases.audienceRevision} + 1` })
        .where(canvasKey(scope))
        .run();
    },
    invalidateCanvasEdits(scope: AgentCanvasScope, verifiedBaseline = false) {
      db.update(canvases)
        .set({
          sharingRevision: sql`${canvases.sharingRevision} + 1`,
          ...(verifiedBaseline ? { eligibility: "eligible" } : {}),
        })
        .where(canvasKey(scope))
        .run();
      db.update(grants)
        .set({ selection: [], revision: sql`${grants.revision} + 1` })
        .where(and(canvasGrants(scope), isNull(grants.revokedAt)))
        .run();
      db.update(activity)
        .set({ inverse: null, undoState: "superseded" })
        .where(and(activityScope(scope), eq(activity.undoState, "available")))
        .run();
    },
    revokeConnection(actor: AgentActor, at: number) {
      db.update(connections)
        .set({ revokedAt: at })
        .where(
          and(
            connectionOwner(actor),
            eq(connections.id, actor.connectionId),
            isNull(connections.revokedAt)
          )
        )
        .run();
      const retired = db
        .update(grants)
        .set({
          revision: sql`${grants.revision} + 1`,
          revokedAt: at,
          selection: [],
        })
        .where(
          and(
            eq(grants.personId, actor.personId),
            eq(grants.storeId, actor.storeId),
            eq(grants.connectionId, actor.connectionId),
            isNull(grants.revokedAt)
          )
        )
        .returning({ canvasId: grants.canvasId })
        .all();
      for (const { canvasId } of retired) {
        db.update(canvases)
          .set({ audienceRevision: sql`${canvases.audienceRevision} + 1` })
          .where(canvasKey({ ...actor, canvasId }))
          .run();
      }
    },
    appendFeed(
      scope: AgentCanvasScope,
      effect: AgentFeedEntry["effect"],
      at: number,
      extra?: { grantId?: string; changeId?: string }
    ) {
      const state = db
        .update(canvases)
        .set({ feedSequence: sql`${canvases.feedSequence} + 1` })
        .where(and(canvasKey(scope), isNull(canvases.retiredAt)))
        .returning({ sequence: canvases.feedSequence })
        .get();
      if (state !== undefined) {
        db.insert(museAgentFeed)
          .values({ ...scope, ...state, effect, recordedAt: at, ...extra })
          .run();
      }
    },
    canvasActivity(scope: AgentCanvasScope, cursor?: AgentActivityCursor) {
      const limit = 100;
      const rows = db
        .select()
        .from(activity)
        .where(
          and(
            activityScope(scope),
            cursor === undefined
              ? undefined
              : sql`(${activity.createdAt}, ${activity.id}) < (${cursor.at}, ${cursor.changeId})`
          )
        )
        .orderBy(desc(activity.createdAt), desc(activity.id))
        .limit(limit + 1)
        .all();
      const entries = rows.slice(0, limit);
      const last = entries.at(-1);
      return {
        entries,
        nextCursor:
          rows.length > limit && last !== undefined
            ? { at: last.createdAt, changeId: last.id }
            : null,
      };
    },
    activityById(scope: AgentCanvasScope, changeId: string) {
      return db
        .select()
        .from(activity)
        .where(and(activityScope(scope), eq(activity.id, changeId)))
        .get();
    },
  };
}
