import { mediaReferencesInText } from "@splayflo/sync";
import { listStoredCanvasIds } from "@/storage/local/canvases/listStoredCanvasIds";
import { readCanvasIndex } from "@/storage/local/canvases/readCanvasIndex";
import { readCanvasSnapshotText } from "@/storage/local/canvases/readCanvasSnapshotText";
import { createMediaStores } from "@/storage/local/media/createMediaStores";
import { listAssetIds } from "@/storage/local/media/listAssetIds";
import { MEDIA_GRACE_MS } from "./constants";
import { planCanvasRepair } from "./planCanvasRepair";
import { planMediaMarks } from "./planMediaMarks";
import { readMediaMarks } from "./readMediaMarks";
import { readStoredMediaReferences } from "./readStoredMediaReferences";
import { referencedAssetIds } from "./referencedAssetIds";

export type MediaCleanupMeasurement = {
  /** Wall time of the whole dry run, in ms. */
  totalMs: number;
  /** Wall time of the read step alone (step 1 of a pass). */
  readMs: number;
  /** The longest synchronous parse-and-walk of one snapshot: the pass's worst single block of the main thread. */
  longestSnapshotMs: number;
  snapshots: number;
  unparseableSnapshots: number;
  historyRecords: number;
  blobs: number;
  referenced: number;
  wouldRecover: number;
  wouldDeleteOrphanHistories: number;
  wouldMark: number;
  wouldUnmark: number;
  /** Blobs a pass would delete right now: none on a device that never ran one. */
  wouldDeleteNow: number;
};

/**
 * A cleanup pass's reads and decisions without its writes: how long it takes
 * on this device's data, and what it would change. Dev builds of Muse put it
 * on `window.flowMeasureMediaCleanup` (storage seam step 5 plan, Task 8).
 */
export async function measureLocalMediaCleanup(input: {
  localStorage: Storage;
  now: () => number;
}): Promise<MediaCleanupMeasurement> {
  const started = performance.now();

  let longestSnapshotMs = 0;
  for (const id of listStoredCanvasIds(input.localStorage)) {
    const text = readCanvasSnapshotText(input.localStorage, id);
    if (text === null) {
      continue;
    }
    const before = performance.now();
    mediaReferencesInText(text);
    longestSnapshotMs = Math.max(longestSnapshotMs, performance.now() - before);
  }

  const readStarted = performance.now();
  const references = await readStoredMediaReferences(input.localStorage);
  const readMs = performance.now() - readStarted;

  const list = readCanvasIndex(input.localStorage);
  const repair = planCanvasRepair(
    references,
    list.kind === "present"
      ? new Set(list.value.canvases.map((entry) => entry.id))
      : null
  );
  const referenced = referencedAssetIds(references, repair.orphanHistories);
  // This device's own media, over the global `indexedDB`, as Muse's storage opens it.
  const stores = createMediaStores();
  const blobIds = await listAssetIds(stores);
  const marks = planMediaMarks({
    blobIds,
    referenced,
    marks: await readMediaMarks(stores),
    now: input.now(),
    grace: MEDIA_GRACE_MS,
  });

  return {
    totalMs: performance.now() - started,
    readMs,
    longestSnapshotMs,
    snapshots: references.snapshots.size,
    unparseableSnapshots: references.unparseable.length,
    historyRecords: references.histories.length,
    blobs: blobIds.length,
    referenced: blobIds.filter((id) => referenced.has(id)).length,
    wouldRecover: repair.recover.length,
    wouldDeleteOrphanHistories: repair.orphanHistories.length,
    wouldMark: marks.mark.length,
    wouldUnmark: marks.unmark.length,
    wouldDeleteNow: marks.expired.length,
  };
}
