import { parseDocId } from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import type { LockManagerLike } from "@/storage/types";
import { SYNC_DELETED_STORE } from "./constants";
import type {
  CanvasMaintenance,
  CheckCanvasMaintenance,
} from "./createCanvasPresence";
import { readUnreadableDocs } from "./readUnreadableDocs";
import { rebuildDocFromServer } from "./rebuildDocFromServer";
import type { RebuildOutcome, SyncClient } from "./types";
import { withWebLockIfFree } from "./withWebLockIfFree";

/** The canvases in the `deleted` store. */
async function deletedCanvases(db: IDBDatabase): Promise<Set<string>> {
  const keys = await promisifyRequest(
    db
      .transaction(SYNC_DELETED_STORE)
      .objectStore(SYNC_DELETED_STORE)
      .getAllKeys()
  );
  return new Set(keys.flatMap((key) => (typeof key === "string" ? [key] : [])));
}

/**
 * The daily pass's decision for the documents of the person's database
 * whose rows cannot be read (sync step 2's later-parts note for part H:
 * "decide them: drop a dead canvas's rows, or rebuild from the server"), in
 * the tab that holds it, run after the cleanup pass once the stream has
 * caught up (it asks the server, so never under `flow:media-gc`). Each
 * document `readUnreadableDocs` finds is decided so:
 * - a document of a canvas in the `deleted` store (its canvas document or a
 *   history) is left to the deleted-canvas sweep (`sweepDeletedCanvases`),
 *   which drops it with the canvas once its deletion flag is answered;
 * - one holding a row the server may not hold (`UnreadableDoc.sent` false:
 *   an unacked `l:` row, a `q:` row, a value that is not a row) keeps every
 *   row, logged, unasked: a row this device has not sent is never dropped;
 * - one whose canvas is open in this tab (`isOpenHere`) is left alone;
 * - otherwise (a live canvas's document or history, or the list) the
 *   server's copy is asked for (`client.serverCopy`): none (offline, a
 *   failed request, a history the removal handler owns) or `deleted` (the
 *   client's deletion handler has it) keeps the rows; a copy is written in
 *   place of the rows by `rebuildDocFromServer` (only when the rows are the
 *   ones judged, every one is sent, and the copy holds what each readable
 *   row holds), under the canvas's lock taken with `ifAvailable` and never
 *   across the request (a canvas another tab holds or waits for, or any
 *   canvas without Web Locks, keeps its rows); the list takes no lock (every
 *   tab holds it, and the rebuild replaces only the rows it judged).
 * Nothing is asked or written while the tab takes no edit (`mayEdit`, asked
 * before each request and again right before each write). A document whose
 * rebuild fails is logged and left for the next pass. Answers the documents
 * rebuilt. A failed read of the documents rejects.
 */
export async function rebuildUnreadableDocs(input: {
  db: IDBDatabase;
  client: Pick<SyncClient, "serverCopy">;
  locks: LockManagerLike | null;
  /** The canvas's lock: `flow:canvas:<personId>:<id>`. */
  lockName: (canvasId: string) => string;
  withMaintenance?: CanvasMaintenance;
  /** Whether this tab has the canvas open (a session, or a copy `load` keeps). */
  isOpenHere: (canvasId: string) => boolean;
  /** Whether the tab takes edits: false while it is inert under a sign-out, or stopped. */
  mayEdit: () => boolean;
}): Promise<string[]> {
  const { db, client, locks, lockName, isOpenHere, mayEdit, withMaintenance } =
    input;
  if (!mayEdit()) {
    return [];
  }
  const unreadable = await readUnreadableDocs(db);
  if (unreadable.length === 0) {
    return [];
  }
  const deleted = await deletedCanvases(db);
  const rebuilt: string[] = [];
  for (const { docId, rowKeys, sent } of unreadable) {
    const parsed = parseDocId(docId);
    const canvasId =
      parsed === null || parsed.kind === "list" ? null : parsed.canvasId;
    if (parsed === null || (canvasId !== null && deleted.has(canvasId))) {
      continue;
    }
    if (!sent) {
      console.warn(
        `flow: ${docId} cannot be read and holds a row the server may not hold; its rows are kept`
      );
      continue;
    }
    if (canvasId !== null && isOpenHere(canvasId)) {
      continue;
    }
    if (!mayEdit()) {
      break;
    }
    try {
      const copy = await client.serverCopy(docId);
      if (copy === null || copy === "deleted") {
        continue;
      }
      const write = async (
        check?: CheckCanvasMaintenance
      ): Promise<RebuildOutcome | null> =>
        mayEdit() && (canvasId === null || !isOpenHere(canvasId))
          ? await rebuildDocFromServer(db, { docId, rowKeys, copy }, check)
          : null;
      let outcome: RebuildOutcome | null = null;
      if (canvasId === null) {
        outcome = await write();
      } else {
        const rebuild = async (check?: CheckCanvasMaintenance) => {
          const locked = await withWebLockIfFree(
            locks,
            lockName(canvasId),
            () => write(check)
          );
          return locked.ran ? locked.value : null;
        };
        if (withMaintenance === undefined) {
          outcome = await rebuild();
        } else {
          const guarded = await withMaintenance(canvasId, rebuild);
          outcome = guarded.ran ? guarded.value : null;
        }
      }
      if (outcome === "rebuilt") {
        rebuilt.push(docId);
        console.warn(
          `flow: ${docId} could not be read; it was rebuilt from the server's copy`
        );
      } else if (outcome !== null) {
        console.warn(
          `flow: ${docId} could not be read and was not rebuilt (${outcome}); its rows are kept`
        );
      }
    } catch (error) {
      console.warn(
        `flow: the rebuild of ${docId} from the server failed; the next pass tries again`,
        error
      );
    }
  }
  return rebuilt;
}
