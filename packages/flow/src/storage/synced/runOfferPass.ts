import { MEDIA_MISSING_MAX_HASHES } from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import { MEDIA_LOCK } from "@/storage/constants";
import { isMediaHash } from "@/storage/local/media/isMediaHash";
import { listAssetIds } from "@/storage/local/media/listAssetIds";
import { queueUpload } from "@/storage/local/media/queueUpload";
import type { MediaStores } from "@/storage/local/media/types";
import { withWebLock } from "@/storage/local/withWebLock";
import type { LockManagerLike, MediaRemote } from "@/storage/types";
import {
  SYNC_DOCS_STORE,
  SYNC_META_OFFER_DUE_KEY,
  SYNC_META_OFFERED_UP_TO_KEY,
  SYNC_META_STORE,
  SYNC_ROWS_STORE,
} from "./constants";
import { isOfferCounter } from "./isOfferCounter";
import { readDocumentReferences } from "./readDocumentReferences";
import { readSyncRefusedFiles } from "./readSyncRefusedFiles";
import type { OfferPassResult } from "./types";

/**
 * Records that every adoption up to `startedWith`, the `offerDue` the pass
 * read with the references, was offered: `meta.offeredUpTo` becomes it, in
 * one readwrite transaction, only when that raises it (§6). `offerDue` is
 * never deleted, so a value compared here never recurs: an adoption that
 * committed meanwhile raised `offerDue` past it, and its files are the next
 * pass's. A value of either that is not a counter (a stored `null`
 * included) is left for the daily repair (`repairSyncMeta`), and reads as
 * due until then.
 */
async function recordOffered(
  db: IDBDatabase,
  startedWith: unknown
): Promise<void> {
  if (!isOfferCounter(startedWith)) {
    return;
  }
  const tx = db.transaction(SYNC_META_STORE, "readwrite");
  const meta = tx.objectStore(SYNC_META_STORE);
  const stored = await promisifyRequest<unknown>(
    meta.get(SYNC_META_OFFERED_UP_TO_KEY)
  );
  // Absent, and only absent, is 0: a stored null is malformed (§6).
  const offered = stored === undefined ? 0 : stored;
  if (isOfferCounter(offered) && startedWith > offered) {
    meta.put(startedWith, SYNC_META_OFFERED_UP_TO_KEY);
  }
  await promisifyRequest(tx);
}

/**
 * One offer pass for the signed-in person (sync spec §11, "Offering files"):
 * the files their documents refer to that this device holds are asked about
 * with `missing`, `MEDIA_MISSING_MAX_HASHES` (500) at a time, and each one the
 * server lacks gets a fresh upload-queue entry (`queueUpload`, under the
 * media lock), which unparks a parked one; the caller then has the schedule
 * send them. Only this person's database is read (`readDocumentReferences`,
 * never another person's, the legacy stores or the queue), in one readonly
 * transaction that also reads `offerDue` and `refusedFiles`; a hash in
 * `refusedFiles` is never asked about again. A pass that asked about every
 * reference and queued every file the server lacks is `checked`, and records
 * the `offerDue` it read with the references as `offeredUpTo` when that
 * raises it (`recordOffered`). A pass that cannot ask the server (offline,
 * no media remote, the remote signed in as someone else or nobody, a
 * `missing` that fails) says so and records nothing, and so does one whose
 * queue write failed (logged by `queueUpload`), so a file never counts as
 * offered when it is not queued. `signal` ends when the tab stops (the
 * storage's `close()`, `forget`'s stop of the tab, or its let-go for another
 * tab's sign-out): a pass asks it inside
 * the media lock, before each queue write, and once it has ended queues
 * nothing more and answers unchecked, so no entry lands after `forget`
 * dropped the person's.
 * Never rejects: any other failure answers unchecked, logged.
 */
export async function runOfferPass(input: {
  db: IDBDatabase;
  stores: MediaStores;
  remote: MediaRemote | undefined;
  locks: LockManagerLike | null;
  isOnline: () => boolean;
  now: () => number;
  personId: string;
  signal: AbortSignal;
}): Promise<OfferPassResult> {
  const { db, stores, remote, personId } = input;
  let queued = 0;
  if (
    remote === undefined ||
    remote.personId() !== personId ||
    !input.isOnline()
  ) {
    return { checked: false, queued };
  }
  try {
    const tx = db.transaction([
      SYNC_DOCS_STORE,
      SYNC_ROWS_STORE,
      SYNC_META_STORE,
    ]);
    const [startedWith, refused, references] = await Promise.all([
      promisifyRequest<unknown>(
        tx.objectStore(SYNC_META_STORE).get(SYNC_META_OFFER_DUE_KEY)
      ),
      readSyncRefusedFiles(tx),
      readDocumentReferences(tx),
    ]);
    const skipped = new Set(refused);
    const held = new Set(await listAssetIds(stores));
    const hashes = [...references].filter(
      (hash) => isMediaHash(hash) && held.has(hash) && !skipped.has(hash)
    );
    let complete = true;
    for (
      let start = 0;
      start < hashes.length;
      start += MEDIA_MISSING_MAX_HASHES
    ) {
      const batch = hashes.slice(start, start + MEDIA_MISSING_MAX_HASHES);
      let missing: ReadonlySet<string>;
      try {
        missing = new Set(await remote.missing(batch, input.signal));
      } catch (error) {
        console.warn(
          "flow: the server could not say which files it lacks; a later offer pass asks again",
          error
        );
        return { checked: false, queued };
      }
      const lacking = batch.filter((hash) => missing.has(hash));
      if (lacking.length === 0) {
        continue;
      }
      let stopped = false;
      await withWebLock(input.locks, MEDIA_LOCK, async () => {
        for (const hash of lacking) {
          // Asked inside the section: `forget` stops the tab before it drops
          // the person's queue entries under this lock, so nothing is queued
          // after the drop.
          if (input.signal.aborted) {
            stopped = true;
            return;
          }
          if (await queueUpload({ stores, personId, hash, now: input.now() })) {
            queued += 1;
          } else {
            complete = false;
          }
        }
      });
      if (stopped) {
        return { checked: false, queued };
      }
    }
    if (!complete) {
      return { checked: false, queued };
    }
    await recordOffered(db, startedWith);
    return { checked: true, queued };
  } catch (error) {
    console.warn(
      "flow: the offer pass failed; a later pass offers the files",
      error
    );
    return { checked: false, queued };
  }
}
