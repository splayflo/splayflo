import { listAssetIds } from "@/storage/local/media/listAssetIds";
import type { MediaStores } from "@/storage/local/media/types";
import { applyMediaMarks } from "@/storage/local/mediaCleanup/applyMediaMarks";
import { deleteExpiredMedia } from "@/storage/local/mediaCleanup/deleteExpiredMedia";
import { planMediaMarks } from "@/storage/local/mediaCleanup/planMediaMarks";
import { readMediaMarks } from "@/storage/local/mediaCleanup/readMediaMarks";
import { writeMediaCleanupLastRun } from "@/storage/local/mediaCleanup/writeMediaCleanupLastRun";
import type { GarbageResult, LockManagerLike } from "@/storage/types";
import { errorText } from "@/utils/errorText";
import { SYNC_MEDIA_GC_LAST_RUN_KEY } from "./constants";
import type { DeviceMediaReferences } from "./types";

/**
 * One cleanup pass of the synced kind (sync spec §11, "The device's cleanup
 * pass"), run by `collectMediaGarbage` under its schedule and lock. First the
 * device's sweeps (`sweeps`, in order: the rows a deleted canvas left, the
 * person's `meta`), each of whose failure is logged and the next goes on,
 * since a sweep only ever drops or repairs what is read after it; so a file
 * only the rows a sweep dropped referred to is judged in this pass. Then
 * 3.1's pass with its references read from every person database, every
 * overlay, the legacy stores and the upload queue (`references`); each blob is
 * marked or unmarked (`planMediaMarks`), and under `flow:media` a blob
 * unreferenced for longer than `grace` (at once with 0) is deleted
 * (`deleteExpiredMedia`), only when `mayDelete` (Web Locks). A database
 * skipped for a sign-out under way leaves a partial picture: that run marks
 * nothing new and deletes nothing, and still clears the mark of every blob
 * it found referenced. Then the daily offer pass (`offer`), and last the
 * run, recorded under `SYNC_MEDIA_GC_LAST_RUN_KEY`. The recovered canvases
 * and the rebuild of unreadable documents are not the pass's: they ask the
 * server, so they run after it, once it has let go of `flow:media-gc`
 * (`createRelistAfterPass`), and `recovered` is 0. Orphan histories are the
 * server's (§11), so none is deleted here. Any other failure stops the pass
 * where it is, logs why, and leaves the last-run time, so the next app open
 * tries again.
 */
export async function runSyncedMediaCleanupPass(input: {
  stores: MediaStores;
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  mayDelete: boolean;
  grace: number;
  references: () => Promise<DeviceMediaReferences>;
  /** The daily offer pass. */
  offer: () => Promise<unknown>;
  /** The device's sweeps, run first, in order. */
  sweeps: readonly (() => Promise<unknown>)[];
}): Promise<GarbageResult> {
  const { stores, locks, now, grace } = input;
  for (const sweep of input.sweeps) {
    try {
      await sweep();
    } catch (error) {
      console.warn(
        "flow: a sweep of the device's cleanup pass failed; the pass goes on, and the next one sweeps again",
        error
      );
    }
  }
  try {
    const { references, skipped } = await input.references();
    const plan = planMediaMarks({
      blobIds: await listAssetIds(stores),
      referenced: references,
      marks: await readMediaMarks(stores),
      now: now(),
      grace,
    });
    const partial = skipped.length > 0;
    if (partial) {
      console.warn(
        `flow: a sign-out is under way for ${skipped.join(", ")}, whose database the cleanup pass skipped; it deletes nothing this run`
      );
    }
    const marks = partial ? { ...plan, mark: [], expired: [] } : plan;
    await applyMediaMarks(stores, marks, now());
    const deleted =
      input.mayDelete && locks !== null && !partial
        ? await deleteExpiredMedia({
            stores,
            locks,
            expired: marks.expired,
            now,
            grace,
          })
        : 0;
    await input.offer();
    writeMediaCleanupLastRun(
      input.localStorage,
      now(),
      SYNC_MEDIA_GC_LAST_RUN_KEY
    );
    return {
      ran: true,
      marked: marks.mark.length,
      unmarked: marks.unmark.length,
      deleted,
      recovered: 0,
      orphanHistoriesDeleted: 0,
    };
  } catch (error) {
    console.warn(
      "flow: the media cleanup pass stopped; it runs again at the next app open",
      error
    );
    return { ran: false, reason: "stopped", detail: errorText(error) };
  }
}
