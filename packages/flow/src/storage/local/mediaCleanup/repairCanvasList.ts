import { nextRecoveredCanvasNumber } from "@splayflo/sync";
import { CANVAS_INDEX_LOCK } from "@/storage/constants";
import { readCanvasIndex } from "@/storage/local/canvases/readCanvasIndex";
import { readCanvasSnapshotText } from "@/storage/local/canvases/readCanvasSnapshotText";
import { recoveredCanvasEntries } from "@/storage/local/canvases/recoveredCanvasEntries";
import { writeCanvasIndex } from "@/storage/local/canvases/writeCanvasIndex";
import { withWebLock } from "@/storage/local/withWebLock";
import type { HistoryKind, LockManagerLike } from "@/storage/types";
import { isStorageFullError } from "@/utils/isStorageFullError";
import type {
  CanvasRepairPlan,
  CanvasRepairResult,
  StoredHistoryReferences,
} from "./types";

/**
 * Step 2 of a cleanup pass (storage seam §7), under `flow:canvas-index`. It
 * reads the list again and changes nothing unless the list is present and
 * readable. A planned canvas is listed only if its snapshot is still stored
 * and it is still unlisted: a `remove` that finished during the pass deleted
 * the snapshot first, so it never comes back. A planned orphan record is
 * deleted only while its canvas still has neither a list entry nor a
 * snapshot, and only when `deleteOrphans` (the pass holds Web Locks).
 * Full storage refuses only the recovery: the lost canvases stay unlisted,
 * their snapshots still protect their media, and the pass goes on, so a
 * full device still has its media cleaned up. Any other refusal throws.
 */
export async function repairCanvasList(input: {
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  plan: CanvasRepairPlan;
  deleteOrphans: boolean;
  deleteHistory: (
    kind: HistoryKind,
    canvasId: string,
    nodeId: string
  ) => Promise<void>;
}): Promise<CanvasRepairResult> {
  const { localStorage: storage, plan } = input;
  if (plan.recover.length === 0 && plan.orphanHistories.length === 0) {
    return { recovered: 0, deletedHistories: [] };
  }
  return withWebLock(input.locks, CANVAS_INDEX_LOCK, async () => {
    const read = readCanvasIndex(storage);
    if (read.kind !== "present") {
      return { recovered: 0, deletedHistories: [] };
    }
    const listed = new Set(read.value.canvases.map((entry) => entry.id));
    const lost = plan.recover.filter(
      (id) => !listed.has(id) && readCanvasSnapshotText(storage, id) !== null
    );
    let recoveredCount = 0;
    if (lost.length > 0) {
      const recovered = recoveredCanvasEntries(
        storage,
        lost,
        input.now,
        nextRecoveredCanvasNumber(read.value.canvases)
      );
      try {
        writeCanvasIndex(
          { ...read.value, canvases: [...read.value.canvases, ...recovered] },
          storage
        );
        for (const entry of recovered) {
          listed.add(entry.id);
        }
        recoveredCount = recovered.length;
      } catch (error) {
        if (!isStorageFullError(error)) {
          throw error;
        }
        console.warn(
          "flow: storage is full, so lost canvases stay unlisted until a later pass",
          error
        );
      }
    }

    const deletedHistories: StoredHistoryReferences[] = [];
    if (input.deleteOrphans) {
      for (const record of plan.orphanHistories) {
        const owner = record.owner;
        if (
          owner === null ||
          listed.has(owner.canvasId) ||
          readCanvasSnapshotText(storage, owner.canvasId) !== null
        ) {
          continue;
        }
        await input.deleteHistory(record.kind, owner.canvasId, owner.nodeId);
        deletedHistories.push(record);
      }
    }
    return { recovered: recoveredCount, deletedHistories };
  });
}
