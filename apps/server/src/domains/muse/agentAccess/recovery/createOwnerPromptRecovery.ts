import {
  captureNativePromptSnapshot,
  type NativePromptSnapshot,
  replaceNativePromptSnapshot,
  sharedCanvasPromptRevision,
  sharedCanvasRevision,
} from "@splayflo/sync";
import { and, desc, eq, sql } from "drizzle-orm";
import { museAgentActivity, museAgentPromptMutations } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import type { createAgentAccess } from "@/domains/muse/agentAccess/createAgentAccess";
import type {
  AgentAnnouncer,
  AgentCanvasScope,
  AgentSharingRefusal,
} from "@/domains/muse/agentAccess/types";
import {
  type OwnerPromptTarget,
  readOwnerPromptFragment,
} from "./readOwnerPromptFragment";

const changesTable = museAgentPromptMutations;
const activity = museAgentActivity;
const unavailable: AgentSharingRefusal = {
  kind: "refused",
  code: "unavailable",
};

export type OwnerPromptChoice = OwnerPromptTarget & {
  requestId: string;
  sharingRevision: number;
  expectedRevision: string;
} & ({ choice: "merged" } | { choice: "draft"; draft: NativePromptSnapshot });

function selectionScope(
  scope: AgentCanvasScope,
  target: OwnerPromptTarget,
  sharingRevision: number
) {
  return and(
    eq(changesTable.personId, scope.personId),
    eq(changesTable.storeId, scope.storeId),
    eq(changesTable.canvasId, scope.canvasId),
    eq(changesTable.nodeId, target.node.id),
    eq(changesTable.incarnationClient, target.node.incarnation.client),
    eq(changesTable.incarnationClock, target.node.incarnation.clock),
    eq(changesTable.field, target.field),
    eq(activity.sharingRevision, sharingRevision)
  );
}

const activityJoin = and(
  eq(activity.personId, changesTable.personId),
  eq(activity.storeId, changesTable.storeId),
  eq(activity.canvasId, changesTable.canvasId),
  eq(activity.id, changesTable.changeId)
);

export function createOwnerPromptRecovery({
  db,
  access,
  now,
  announce,
}: {
  db: AppDatabase;
  access: ReturnType<typeof createAgentAccess>;
  now(): number;
  announce: AgentAnnouncer;
}) {
  function hasRecordedActivity(
    scope: AgentCanvasScope,
    target: OwnerPromptTarget,
    revision: number
  ): boolean {
    return (
      db
        .select({ id: activity.id })
        .from(activity)
        .where(
          and(
            eq(activity.personId, scope.personId),
            eq(activity.storeId, scope.storeId),
            eq(activity.canvasId, scope.canvasId),
            eq(activity.sharingRevision, revision),
            sql`exists (
        select 1 from json_each(${activity.focus}) as card
        where json_extract(card.value, '$.nodeId') = ${target.node.id}
          and json_extract(card.value, '$.incarnation.client') = ${target.node.incarnation.client}
          and json_extract(card.value, '$.incarnation.clock') = ${target.node.incarnation.clock}
      )`
          )
        )
        .limit(1)
        .get() !== undefined
    );
  }

  return {
    read(personId: string, canvasId: string, target: OwnerPromptTarget) {
      return access.withOwner(personId, canvasId, (tx) => {
        const canvas = tx.readCanvas();
        const fragment =
          canvas === null ? null : readOwnerPromptFragment(canvas.doc, target);
        const snapshot =
          fragment === null ? null : captureNativePromptSnapshot(fragment);
        if (fragment === null || snapshot === null) {
          return unavailable;
        }
        const scope = { personId, storeId: tx.storeId, canvasId };
        const state = access.store.canvas(scope);
        if (state !== undefined && state.retiredAt !== null) {
          return unavailable;
        }
        const sharingRevision = state?.sharingRevision ?? 0;
        const changes =
          state === undefined
            ? []
            : db
                .select({
                  beforeRevision: changesTable.beforeRevision,
                  afterRevision: changesTable.afterRevision,
                  before: changesTable.before,
                  after: changesTable.after,
                  recordedAt: changesTable.recordedAt,
                })
                .from(changesTable)
                .innerJoin(activity, activityJoin)
                .where(selectionScope(scope, target, sharingRevision))
                .orderBy(
                  desc(changesTable.recordedAt),
                  desc(changesTable.changeId)
                )
                .limit(64)
                .all();
        return {
          kind: "current",
          canRecover:
            changes.length > 0 ||
            hasRecordedActivity(scope, target, sharingRevision),
          sharingRevision,
          currentRevision: sharedCanvasPromptRevision(fragment),
          snapshot,
          changes,
        };
      });
    },
    resolve(personId: string, canvasId: string, request: OwnerPromptChoice) {
      const result = access.mutateOwner(personId, canvasId, (tx) => {
        const canvas = tx.readCanvas();
        const fragment =
          canvas === null ? null : readOwnerPromptFragment(canvas.doc, request);
        if (fragment === null) {
          return unavailable;
        }
        const scope = { personId, storeId: tx.storeId, canvasId };
        const receiptTarget = `prompt-recovery:${canvasId}`;
        const fingerprint = sharedCanvasRevision(request);
        const previous = access.store.management(
          scope,
          receiptTarget,
          request.requestId
        );
        if (previous !== undefined) {
          return previous.fingerprint === fingerprint
            ? previous.outcome
            : ({
                kind: "refused",
                code: "request_reused",
              } satisfies AgentSharingRefusal);
        }
        const state = access.store.canvas(scope);
        if (
          state === undefined ||
          state.retiredAt !== null ||
          state.sharingRevision !== request.sharingRevision ||
          sharedCanvasPromptRevision(fragment) !== request.expectedRevision
        ) {
          return {
            kind: "refused",
            code: "prompt_changed",
          } satisfies AgentSharingRefusal;
        }
        if (!hasRecordedActivity(scope, request, request.sharingRevision)) {
          return unavailable;
        }
        const time = now();
        if (request.choice === "draft") {
          replaceNativePromptSnapshot(fragment, request.draft);
          if (!tx.writeCanvas(time)) {
            throw new Error("The shared prompt recovery write did not commit.");
          }
          access.store.appendFeed(scope, "canvas", time);
        }
        const outcome = {
          kind: "resolved",
          currentRevision: sharedCanvasPromptRevision(fragment),
        };
        access.store.writeManagement(
          scope,
          receiptTarget,
          request.requestId,
          fingerprint,
          outcome,
          time
        );
        return outcome;
      });
      if (result === null) {
        return unavailable;
      }
      for (const event of result.events) {
        announce(event);
      }
      return result.value ?? unavailable;
    },
  };
}
