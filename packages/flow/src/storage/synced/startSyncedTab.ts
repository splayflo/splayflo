import { LIST_DOC_ID } from "@splayflo/sync";
import { applyTabRelay } from "./applyTabRelay";
import {
  type CanvasMaintenance,
  createCanvasPresence,
} from "./createCanvasPresence";
import { createGenerationOutbox } from "./createGenerationOutbox";
import { createRowQueue } from "./createRowQueue";
import { createSyncClient } from "./createSyncClient";
import { createSyncTabChannel } from "./createSyncTabChannel";
import { createTabLiveDocs } from "./createTabLiveDocs";
import { inRowsTransaction } from "./inRowsTransaction";
import { openPersonDatabase } from "./openPersonDatabase";
import { rekeyHeldRows } from "./rekeyHeldRows";
import type {
  GenerationOutbox,
  RowQueue,
  SyncClient,
  SyncedTab,
  SyncedTabOptions,
  SyncTabChannel,
  TabLiveDocs,
} from "./types";
import { withWebLockIfFree } from "./withWebLockIfFree";

/**
 * Starts one tab of the synced kind once the person's id has resolved (sync
 * spec §7, `createSyncedFlowStorage`; §6; §8; §12), in this order:
 * 0. `recover` (the account's `recover(signedIn)`), then the tab's shared
 *    hold of the editing lock (`holdEditing`). While a sign-out holds or
 *    waits for that lock ("signing-out") the tab opens no database and
 *    edits nothing: the start-up never answers, and the page reloads when
 *    the sign-out ends;
 * 1. the person's database (`openPersonDatabase`), whose loss (`versionchange`,
 *    or the browser closing it) calls `reload`;
 * 2. one transaction re-keying every `q:` row as a fresh unacked `l:` row,
 *    before any live copy loads, so they are tried once more (§6); one that
 *    fails is logged, and the rows stay held until the next page load;
 * 3. the write queue, whose `onCommitted` is the client's `committed` and
 *    whose `onOverlaysCommitted` is the caller's;
 * 4. the live documents;
 * 5. the tab channel `flow:sync:<personId>`, listening before the list
 *    opens: another tab's update is applied to the open (or opening) live
 *    copy under `REMOTE_ORIGIN`, and the list's is heard as `onListChange`;
 *    another tab's sign-out message goes to `onSignOut`;
 * 6. the list's live copy, opened from the rows it can read when the server
 *    holds every list row it cannot (logged; the daily pass's rebuild then
 *    replaces the list's rows from the server's copy); a list row it cannot
 *    read that the server may not hold fails the start-up (logged);
 * 7. the sync client (its `relay` is the channel's), its events wired to the
 *    hooks, then started: it listens to the stream.
 * A step that fails rejects, closing what the earlier steps opened (the
 * client, the channel, the queue, every live copy, the connection without
 * `reload`, and then the editing hold), so the caller can start again. The
 * tab's `close()` stops all of it for good.
 */
export async function startSyncedTab(
  options: SyncedTabOptions
): Promise<SyncedTab> {
  const { personId, now, timers } = options;
  // Both before the open: `openPersonDatabase` sets `hasDatabase` and leaves
  // a `forgetting` mark as it is, so a `recover` after it would finish an
  // old `forget` over the live database; and the database opens only under
  // the editing lock (§12).
  await options.recover();
  const editing = await options.holdEditing();
  if (editing === "signing-out") {
    // A sign-out holds or waits for the editing lock: nothing opens, and the
    // page reloads when it ends (`EditingLock.hold`), so this never answers.
    return await new Promise<never>(() => undefined);
  }
  const database = await openPersonDatabase({
    indexedDB: options.indexedDB,
    localStorage: options.localStorage,
    locks: options.locks,
    personId,
    onVersionChange: options.reload,
  }).catch((error: unknown) => {
    editing.release();
    throw error;
  });
  const { db } = database;
  let outbox: GenerationOutbox | null = null;
  let queue: RowQueue | null = null;
  let channel: SyncTabChannel | null = null;
  let opened: TabLiveDocs | null = null;
  let started: SyncClient | null = null;
  let presence: ReturnType<typeof createCanvasPresence> | undefined;
  try {
    await inRowsTransaction(db, (tx) => rekeyHeldRows(tx, now())).catch(
      (error: unknown) => {
        console.warn(
          "flow: the refused (q:) rows could not be re-keyed; they stay held until the next page load",
          error
        );
      }
    );
    // Nothing is queued before the client exists: every writer waits for
    // the start-up to finish.
    const committedTo: { client: SyncClient | null } = { client: null };
    const rows = createRowQueue({
      db,
      timers,
      now,
      onCommitted: (batch) => committedTo.client?.committed(batch),
      onOverlaysCommitted: options.onOverlaysCommitted,
    });
    queue = rows;
    const live = createTabLiveDocs({
      db,
      queue: rows,
      now,
      isOwner: options.isOwner,
    });
    opened = live;
    const tabChannel = createSyncTabChannel({
      channel: options.channel,
      personId,
    });
    channel = tabChannel;
    const canvasPresence =
      options.canvasPresence === undefined
        ? undefined
        : createCanvasPresence({
            db,
            personId,
            locks: options.locks,
            announce: tabChannel.postCanvasPresence,
          });
    presence = canvasPresence;
    const withMaintenance: CanvasMaintenance | undefined =
      canvasPresence === undefined || options.canvasPresence === undefined
        ? undefined
        : (canvasId, task) => {
            const canMaintain = () =>
              options.canvasPresence?.mayEdit() === true &&
              !options.sessions.isOpen(canvasId);
            return canvasPresence
              .withMaintenance(canvasId, async (check) => {
                if (!canMaintain()) {
                  return { ran: false } satisfies { ran: false };
                }
                return await withWebLockIfFree(
                  options.locks,
                  `flow:canvas:${personId}:${canvasId}`,
                  () => task(check)
                );
              })
              .then((result) => (result.ran ? result.value : result));
          };
    const generationOutbox = createGenerationOutbox({
      db,
      personId,
      locks: options.locks,
      canEnqueue: options.canEnqueueGeneration,
      tabChannel,
    });
    outbox = generationOutbox;
    tabChannel.onSignOut(options.onSignOut);
    tabChannel.onUpdate((docId, update) => {
      applyTabRelay(live, docId, update).then((applied) => {
        if (applied && docId === LIST_DOC_ID) {
          options.onListChange();
        }
      });
    });
    await live.open(LIST_DOC_ID);
    const client = createSyncClient({
      personId,
      database,
      queue: rows,
      remote: options.remote,
      locks: options.locks,
      timers,
      now,
      isOnline: options.isOnline,
      live,
      relay: tabChannel.relay,
      sessions: { ...options.sessions, withMaintenance },
      removedHere: options.removedHere,
      device: options.device,
    });
    started = client;
    committedTo.client = client;
    client.onListChange(options.onListChange);
    client.onChangeRefused(options.onChangeRefused);
    client.onCanvasDeleted(options.onCanvasDeleted);
    client.onVersionsSaved(options.onVersionsSaved);
    client.start();
    return {
      personId,
      editing,
      database,
      presence,
      generationOutbox,
      queue: rows,
      live,
      channel: tabChannel,
      client,
      close: () => {
        generationOutbox.close();
        client.close();
        tabChannel.close();
        rows.close();
        for (const docId of live.openIds()) {
          live.close(docId);
        }
        presence?.close();
        database.close();
        editing.release();
      },
    };
  } catch (error) {
    outbox?.close();
    started?.close();
    channel?.close();
    queue?.close();
    for (const docId of opened?.openIds() ?? []) {
      opened?.close(docId);
    }
    presence?.close();
    database.close();
    editing.release();
    throw error;
  }
}
