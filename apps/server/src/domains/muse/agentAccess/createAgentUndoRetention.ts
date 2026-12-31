import { collectMediaReferences, collectPageIds } from "@splayflo/sync";
import * as Y from "@splayflo/sync/document";
import { and, eq, gt } from "drizzle-orm";
import { museAgentActivity as activity } from "@/core/db/schema";
import type { AppDatabase } from "@/core/db/types";
import { isSelectionInverse } from "./graph/selectionInverse";

/** Undo can be the last owner of a removed node's History or original file. */
export function createAgentUndoRetention(
  db: AppDatabase,
  personId: string,
  storeId: string,
  now: number
) {
  const media = new Set<string>();
  const pages = new Set<string>();
  const nodes = new Map<string, Set<string>>();
  const collect = (value: unknown) => {
    for (const hash of collectMediaReferences(value)) {
      media.add(hash);
    }
    for (const page of collectPageIds(value)) {
      pages.add(page);
    }
  };
  const seen = new Set<string>();
  const scope = and(
    eq(activity.personId, personId),
    eq(activity.storeId, storeId),
    eq(activity.undoState, "available"),
    gt(activity.undoDeadline, now)
  );
  function refresh(canvasId?: string) {
    for (const row of db
      .select({ canvasId: activity.canvasId, id: activity.id })
      .from(activity)
      .where(
        and(
          scope,
          canvasId === undefined ? undefined : eq(activity.canvasId, canvasId)
        )
      )
      .all()) {
      const key = JSON.stringify([row.canvasId, row.id]);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      const inverse = db
        .select({ value: activity.inverse })
        .from(activity)
        .where(
          and(
            scope,
            eq(activity.canvasId, row.canvasId),
            eq(activity.id, row.id)
          )
        )
        .get()?.value;
      if (!isSelectionInverse(inverse)) {
        collect(inverse);
        continue;
      }
      for (const change of inverse.changes) {
        if (!change.before) {
          continue;
        }
        const snapshot = new Y.Doc();
        try {
          Y.applyUpdate(snapshot, Buffer.from(change.before, "base64"));
          collect(snapshot.getMap("prior").toJSON());
        } finally {
          snapshot.destroy();
        }
        if (change.area === "nodes" && change.fields === null) {
          const ids = nodes.get(row.canvasId) ?? new Set<string>();
          ids.add(change.id);
          nodes.set(row.canvasId, ids);
        }
      }
    }
  }
  refresh();
  return { media, pages, nodes, refresh };
}
