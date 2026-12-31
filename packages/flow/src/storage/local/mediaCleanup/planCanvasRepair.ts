import type { CanvasRepairPlan, StoredReferences } from "./types";

/**
 * What step 2 of a pass would change: stored snapshots the list lost, to be
 * listed again, and history records whose canvas has neither a list entry
 * nor a snapshot, to be deleted. With no readable list (`listed` null)
 * nothing: a lost canvas and a deleted one look the same then.
 */
export function planCanvasRepair(
  references: StoredReferences,
  listed: ReadonlySet<string> | null
): CanvasRepairPlan {
  if (listed === null) {
    return { recover: [], orphanHistories: [] };
  }
  return {
    recover: [...references.snapshots.keys()].filter((id) => !listed.has(id)),
    orphanHistories: references.histories.filter(
      (record) =>
        record.owner !== null &&
        !listed.has(record.owner.canvasId) &&
        !references.snapshots.has(record.owner.canvasId)
    ),
  };
}
