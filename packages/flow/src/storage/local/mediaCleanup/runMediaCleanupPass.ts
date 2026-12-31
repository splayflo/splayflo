import { readCanvasIndex } from "@/storage/local/canvases/readCanvasIndex";
import { deleteChatHistory } from "@/storage/local/histories/deleteChatHistory";
import { deleteLlmHistory } from "@/storage/local/histories/deleteLlmHistory";
import { deleteTextEditorHistory } from "@/storage/local/histories/deleteTextEditorHistory";
import { listAssetIds } from "@/storage/local/media/listAssetIds";
import type { MediaStores } from "@/storage/local/media/types";
import type {
  GarbageResult,
  HistoryKind,
  LockManagerLike,
} from "@/storage/types";
import { errorText } from "@/utils/errorText";
import { applyMediaMarks } from "./applyMediaMarks";
import { deleteExpiredMedia } from "./deleteExpiredMedia";
import { planCanvasRepair } from "./planCanvasRepair";
import { planMediaMarks } from "./planMediaMarks";
import { readMediaMarks } from "./readMediaMarks";
import { readStoredMediaReferences } from "./readStoredMediaReferences";
import { referencedAssetIds } from "./referencedAssetIds";
import { repairCanvasList } from "./repairCanvasList";
import { writeMediaCleanupLastRun } from "./writeMediaCleanupLastRun";

/** Deletes one stored history record of the kind. */
function deleteHistory(
  kind: HistoryKind,
  canvasId: string,
  nodeId: string
): Promise<void> {
  switch (kind) {
    case "llm":
      return deleteLlmHistory(canvasId, nodeId);
    case "textEditor":
      return deleteTextEditorHistory(canvasId, nodeId);
    case "chat":
      return deleteChatHistory(canvasId, nodeId);
    default: {
      const _exhaustive: never = kind;
      throw new Error(`Unhandled history kind: ${_exhaustive}`);
    }
  }
}

/**
 * One cleanup pass, in the order of storage seam §7: read every reference,
 * list lost canvases and drop orphan histories, mark, delete, record the
 * run. `mayDelete` is false without Web Locks: the pass then marks and
 * recovers, and deletes neither media nor histories. `grace` is how old a
 * mark must be before its blob goes (`MEDIA_GRACE_MS`, or 0: at once). Any failure stops the
 * pass where it is, logs why, and leaves the last-run time, so the next app
 * open tries again; the one exception is full storage refusing the recovery,
 * which `repairCanvasList` skips.
 */
export async function runMediaCleanupPass(input: {
  stores: MediaStores;
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  mayDelete: boolean;
  grace: number;
}): Promise<GarbageResult> {
  const { stores, localStorage, locks, now, mayDelete, grace } = input;
  try {
    const references = await readStoredMediaReferences(localStorage);
    const list = readCanvasIndex(localStorage);
    const repaired = await repairCanvasList({
      localStorage,
      locks,
      now,
      plan: planCanvasRepair(
        references,
        list.kind === "present"
          ? new Set(list.value.canvases.map((entry) => entry.id))
          : null
      ),
      deleteOrphans: mayDelete,
      deleteHistory,
    });

    const marks = planMediaMarks({
      blobIds: await listAssetIds(stores),
      referenced: referencedAssetIds(references, repaired.deletedHistories),
      marks: await readMediaMarks(stores),
      now: now(),
      grace,
    });
    await applyMediaMarks(stores, marks, now());

    const deleted =
      mayDelete && locks !== null
        ? await deleteExpiredMedia({
            stores,
            locks,
            expired: marks.expired,
            now,
            grace,
          })
        : 0;

    writeMediaCleanupLastRun(localStorage, now());
    return {
      ran: true,
      marked: marks.mark.length,
      unmarked: marks.unmark.length,
      deleted,
      recovered: repaired.recovered,
      orphanHistoriesDeleted: repaired.deletedHistories.length,
    };
  } catch (error) {
    console.warn(
      "flow: the media cleanup pass stopped; it runs again at the next app open",
      error
    );
    return { ran: false, reason: "stopped", detail: errorText(error) };
  }
}
