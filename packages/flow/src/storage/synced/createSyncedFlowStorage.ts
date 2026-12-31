import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  CANVAS_NODES,
  canvasDocId,
  chatHistoryDocId,
  HISTORY_FIELDS,
  HISTORY_VERSIONS,
  type HistoryDocKind,
  LIST_CANVASES,
  LIST_DOC_ID,
  llmHistoryDocId,
  loadDoc,
  parseDocId,
  REMOTE_ORIGIN,
  readHistoryDoc,
  readNodeIncarnation,
  SYNC_OTHER_DEVICE,
  sharedCanvasRevision,
  textHistoryDocId,
} from "@splayflo/sync";
import { hasGenerationGuard } from "@splayflo/wire";
import { promisifyRequest } from "idb-keyval";
import { atom } from "nanostores";
import * as Y from "yjs";
import { readCanvasSnapshot } from "@/canvasDoc/readCanvasSnapshot";
import type { FieldClassifier } from "@/canvasDoc/types";
import { nextCanvasName } from "@/canvases/nextCanvasName";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import { chatHistoryKey } from "@/chatHistory/chatHistoryKey";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { hasMediaLedgerEntries } from "@/nodes/llm/hasMediaLedgerEntries";
import {
  CANVAS_LOCK_PREFIX,
  CANVAS_NOT_CURRENT_REASON,
  CANVAS_WAITING_REASON,
  SYNCED_FINGERPRINT,
} from "@/storage/constants";
import {
  CanvasDeletedError,
  CanvasReplaceRefusedError,
  NotCanvasWriterError,
  TabInertError,
} from "@/storage/errors";
import { withCanvasLockIfAvailable } from "@/storage/local/canvases/withCanvasLockIfAvailable";
import { createLocalMedia } from "@/storage/local/media/createLocalMedia";
import { createMediaStores } from "@/storage/local/media/createMediaStores";
import { getAsset } from "@/storage/local/media/getAsset";
import { collectMediaGarbage } from "@/storage/local/mediaCleanup/collectMediaGarbage";
import { readDeviceId } from "@/storage/local/readDeviceId";
import { createCanvasSessions } from "@/storage/session/createCanvasSessions";
import { createRecordQueue } from "@/storage/session/createRecordQueue";
import type {
  AdoptInput,
  CanvasForExport,
  CanvasMeta,
  CanvasSaveOptions,
  CollectGarbageOptions,
  GarbageResult,
  HistoryKind,
  LoadedCanvasRead,
  Read,
  RemoveResult,
  ReplaceRefusal,
  StorageTimers,
  SyncedFlowStorageOptions,
} from "@/storage/types";
import {
  $flowClosedCanvases,
  closeFlowCanvas,
  reopenFlowCanvas,
} from "@/stores/flowClosedCanvases";
import { textEditorHistoryKey } from "@/textEditorHistory/textEditorHistoryKey";
import { isRecord } from "@/utils/isRecord";
import { addCanvasListEntry } from "./addCanvasListEntry";
import { addSyncRefusedFile } from "./addSyncRefusedFile";
import { bringLiveCopyUpToRows } from "./bringLiveCopyUpToRows";
import { canvasDocUpdate } from "./canvasDocUpdate";
import { canvasOverlayOf } from "./canvasOverlayOf";
import { closeCanvasCopy } from "./closeCanvasCopy";
import { commitSharedCanvasReplacement } from "./commitSharedCanvasReplacement";
import {
  EMPTY_CANVAS_OVERLAY,
  INITIAL_SYNC_STATUS,
  LIST_EDITED_WRITE_MS,
  SYNC_DELETED_STORE,
  SYNC_DOCS_STORE,
  SYNC_MEDIA_GC_LAST_RUN_KEY,
  SYNC_META_STORE,
  SYNC_META_STORE_ID_KEY,
  SYNC_PENDING_PUSH_MS,
  SYNC_ROWS_STORE,
} from "./constants";
import { createCanvasCopies } from "./createCanvasCopies";
import {
  createCanvasGenerationGuard,
  readCommittedGenerationTarget,
} from "./createCanvasGenerationGuard";
import type { CheckCanvasMaintenance } from "./createCanvasPresence";
import { createEditingLock } from "./createEditingLock";
import { createLocalSyncedFlowStorage } from "./createLocalSyncedFlowStorage";
import { createOfferPasses } from "./createOfferPasses";
import { createPromptRecoveryStorage } from "./createPromptRecoveryStorage";
import { createRefusalRecorder } from "./createRefusalRecorder";
import { createRelistAfterPass } from "./createRelistAfterPass";
import { createSyncedAccount } from "./createSyncedAccount";
import { createSyncedGenerationProtection } from "./createSyncedGenerationProtection";
import { createSyncedHistories } from "./createSyncedHistories";
import { createTabSignOut } from "./createTabSignOut";
import { createVersionsSavedListeners } from "./createVersionsSavedListeners";
import { discardProtectedGenerationDiagnostic } from "./discardProtectedGenerationDiagnostic";
import { generationCommandStores } from "./generationCommandStores";
import { hasRetainedGeneration } from "./hasRetainedGeneration";
import { hasUnreadableCanvasRows } from "./hasUnreadableCanvasRows";
import { inRowsTransaction } from "./inRowsTransaction";
import { isCanvasDeleted } from "./isCanvasDeleted";
import { isDocCounters } from "./isDocCounters";
import { isHistoryDocId } from "./isHistoryDocId";
import { loadDocFromRows } from "./loadDocFromRows";
import { loadDocWithQueuedRows } from "./loadDocWithQueuedRows";
import { localRowKey } from "./localRowKey";
import { markCanvasDeleted } from "./markCanvasDeleted";
import { newCanvasAdoptionRows } from "./newCanvasAdoptionRows";
import { openProtectedGenerationDatabaseToLook } from "./openProtectedGenerationDatabaseToLook";
import { readCanvasList } from "./readCanvasList";
import { readCanvasListEntry } from "./readCanvasListEntry";
import { readDeviceMediaReferences } from "./readDeviceMediaReferences";
import { readHeldCanvas } from "./readHeldCanvas";
import { readPendingGenerationTargets } from "./readPendingGenerationTargets";
import { readProtectedGenerationDiagnostics } from "./readProtectedGenerationDiagnostics";
import { readSharedCanvasManifest } from "./readSharedCanvasManifest";
import { readSharedCanvasSelection } from "./readSharedCanvasSelection";
import { readSyncLastOpened } from "./readSyncLastOpened";
import { readSyncMoved } from "./readSyncMoved";
import { rebuildUnreadableDocs } from "./rebuildUnreadableDocs";
import { relistLostCanvases } from "./relistLostCanvases";
import { removeCanvasListEntry } from "./removeCanvasListEntry";
import { renameCanvasListEntry } from "./renameCanvasListEntry";
import { repairSyncMeta } from "./repairSyncMeta";
import { prepareCanvasReplacement } from "./replaceCanvasAdoptionRows";
import { runOfferPass } from "./runOfferPass";
import { runSyncedMediaCleanupPass } from "./runSyncedMediaCleanupPass";
import { sendGenerationCommands } from "./sendGenerationCommands";
import { startLocalSyncedTab } from "./startLocalSyncedTab";
import { startSyncedTab } from "./startSyncedTab";
import { sweepDeletedCanvases } from "./sweepDeletedCanvases";
import type {
  DeviceRow,
  EditingHold,
  SyncedFlowStorage,
  SyncedTab,
  SyncHandle,
  SyncStatus,
  TabLiveDocs,
} from "./types";
import { withCanvasOverlay } from "./withCanvasOverlay";
import { withWebLockIfFree } from "./withWebLockIfFree";
import { writeCanvasListEdited } from "./writeCanvasListEdited";
import { writeSyncLastOpened } from "./writeSyncLastOpened";

/** Calls every listener; one that throws is logged and the others still run. */
function emit<T>(listeners: ReadonlySet<(value: T) => void>, value: T): void {
  for (const listener of [...listeners]) {
    try {
      listener(value);
    } catch (error) {
      console.warn("flow: a sync listener threw", error);
    }
  }
}

function subscribe<T>(listeners: Set<T>, listener: T): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The list's live copy: open from the start-up on. */
async function listDoc(tab: SyncedTab): Promise<Y.Doc> {
  return tab.live.get(LIST_DOC_ID) ?? (await tab.live.open(LIST_DOC_ID));
}

/**
 * The synced kind's canvas lock, `flow:canvas:<personId>:<id>` (sync spec
 * §7): an account canvas never shares a lock with a legacy canvas of the same
 * id, so `moveOut` never answers `open-elsewhere` for it.
 */
function canvasLockName(personId: string, canvasId: string): string {
  return `${CANVAS_LOCK_PREFIX}${personId}:${canvasId}`;
}

/** The canvas's history copies open in this tab. */
function historyCopiesOf(live: TabLiveDocs, canvasId: string): string[] {
  return live.openIds().filter((docId) => {
    const parsed = parseDocId(docId);
    return isHistoryDocId(parsed) && parsed.canvasId === canvasId;
  });
}

/** The update setting a canvas's `deleted` flag (§2), on an empty document: the root map merges with whatever the canvas holds. */
function deletionFlagUpdate(): Uint8Array {
  const flag = loadDoc("canvas", []);
  flag.getMap(CANVAS_META).set(CANVAS_DELETED_KEY, true);
  const update = Y.encodeStateAsUpdate(flag);
  flag.destroy();
  return update;
}

function hasProtectedGeneration(doc: Y.Doc): boolean {
  return [...doc.getMap<unknown>(CANVAS_NODES).values()].some((node) => {
    const data: unknown = node instanceof Y.Map ? node.get("data") : null;
    const generation =
      data instanceof Y.Map
        ? data.get("generation")
        : isRecord(data)
          ? data.generation
          : undefined;
    return hasGenerationGuard(generation);
  });
}

/** The update removing the entry from the list, made on a scratch copy, so the live copy writes no row of its own for it. */
function listRemovalUpdate(list: Y.Doc, canvasId: string): Uint8Array {
  const scratch = loadDoc("list", [Y.encodeStateAsUpdate(list)]);
  const before = Y.encodeStateVector(scratch);
  removeCanvasListEntry(scratch, canvasId);
  const update = Y.encodeStateAsUpdate(scratch, before);
  scratch.destroy();
  return update;
}

/** Applies an update this tab wrote straight as rows to its open copy, as a relay is (`REMOTE_ORIGIN`, no row). */
function applyToLiveCopy(
  live: TabLiveDocs,
  docId: string,
  update: Uint8Array
): void {
  const doc = live.get(docId);
  if (doc === null) {
    return;
  }
  try {
    Y.applyUpdate(doc, update, REMOTE_ORIGIN);
  } catch (error) {
    console.warn(`flow: an update could not be applied to ${docId}`, error);
  }
}

const HISTORY_EXPORTS = [
  {
    kind: "llm",
    docKind: "llm",
    docId: llmHistoryDocId,
    key: llmHistoryKey,
  },
  {
    kind: "textEditor",
    docKind: "text",
    docId: textHistoryDocId,
    key: textEditorHistoryKey,
  },
  {
    kind: "chat",
    docKind: "chat",
    docId: chatHistoryDocId,
    key: chatHistoryKey,
  },
] satisfies {
  kind: HistoryKind;
  docKind: HistoryDocKind;
  docId: (canvasId: string, nodeId: string) => string;
  key: (canvasId: string, nodeId: string) => string;
}[];

/**
 * The synced kind (sync spec §7): a person's canvases as Yjs documents in
 * their database on this device (§6), kept in step with the server and the
 * person's other tabs (§8, "Tabs of one browser"). It starts at its first use
 * that needs the person, never at construction (Muse builds its storage at
 * module load): `person()` once, then `startSyncedTab` (the account's
 * `recover(signedIn())`, the shared hold of the editing lock
 * `flow:editing:<personId>`, the database, the `q:` re-key, the write
 * queue, the live documents with the list open, the tab channel, the sync
 * client, started). A start-up that fails rejects that call (and lets go of
 * the hold), and the next use starts again. While a sign-out holds or waits
 * for the editing lock the tab opens no database and `account.$signingOut`
 * is true: every use that needs the tab waits (`idle()` answers at once, a
 * lease throws) until the page reloads, which the lock's late grant does.
 * - `canvases.list()` waits for the list to be current (`whenListCurrent`)
 *   and answers its entries, or `unknown`; `rebuildList` answers them as they
 *   are. `create` queues the overlay, and for a snapshot the canvas
 *   document (`buildCanvasDoc` with `fields()`), in one turn; once they
 *   committed it adds the entry (named by `nextCanvasName` over the list
 *   when no name is given) and resolves once that committed. Their batch
 *   failing rejects it, and no entry is written. `rename` sets the entry's
 *   name.
 *   `lastOpened` and `setLastOpened` use the person's `meta`.
 * - `load` waits until the canvas is current, opens its live copy (kept
 *   `SYNC_LOAD_KEEP_MS` unless a lease takes it: `createCanvasCopies`) and
 *   answers the snapshot read from it with the overlay laid over it;
 *   absent with neither rows nor an overlay, `waiting` for such a listed
 *   canvas under `copy`.
 * - Leases are `createCanvasSessions`'s, with the lock
 *   `flow:canvas:<personId>:<id>`, the list alone as the owner check, the
 *   live copy `load` left as `lease.document` (stale at once once it has
 *   closed), the copies brought up to the rows before a lease turns owner,
 *   and histories over the documents. `save` queues the overlay and, when
 *   due, the entry's `editedAt` and `nodeCount`, before its first `await`.
 * - `remove` checks the lock, the list and the media ledgers, then writes the
 *   `deleted` flag and the list's removal as one batch, and marks the canvas
 *   deleted once it commits. `readForExport` refuses a canvas that is not
 *   current.
 * - `adopt` writes a moved or imported canvas: its document, histories,
 *   list entry and overlay as one adoption batch, refused before anything
 *   is written for a deleted id, and for `new` a listed one; once it
 *   commits, this tab's open copies get the updates. `replace` first runs
 *   the refusals that need no close (deleted, not current, open in another
 *   tab, a document of it whose rows cannot be read); then, open in this
 *   tab, closes the canvas (`closeFlowCanvas`, `idle()`, `whenClosed`) and
 *   asks about another tab again; then the drain, a failed `idle()`
 *   refusing; and it reopens the canvas whatever the outcome
 *   (`reopenFlowCanvas`). `replaceRefusal` runs the same refusals without
 *   closing anything, and rejects with the inert refusal while a sign-out
 *   keeps the tab inert, asked in the turn it answers.
 *   `wasMoved` reads `meta.moved`. Once an adoption commits, an offer pass
 *   runs (§11), which `adopt` does not wait for.
 * - `sync` is the tab's client, answering before it exists: `$status` its
 *   first status, the waits starting the tab; `onListChange` also hears
 *   another tab's relayed list update; `onVersionsSaved` hears the note
 *   after a reconnect, and an answer no listener has taken is kept and
 *   given to the first listener; the version members (`versions`,
 *   `deletedVersions`, `restoreVersion`, `restoreAsNew`, `sendCanvas`)
 *   start the tab and are its client's.
 * - `idle()` answers `{ failed: false }` at once until the tab is up (the
 *   signed-out page's sign-in waits on it), then the sessions' flushes, the
 *   write queue's, and the creates in flight with their entries' batches,
 *   or `{ failed: true }` as soon as a batch fails.
 * - `media` is the local kind's over the injected `indexedDB`, with its
 *   cleanup pass replaced (§11): `collectGarbage` runs the synced kind's pass
 *   (`runSyncedMediaCleanupPass`) under 3.1's schedule and lock with its own
 *   last-run key: first the device's sweeps (the rows a deleted canvas
 *   left, the person's `meta`), then it keeps what every person database on
 *   this browser, every overlay, the legacy stores and the upload queue
 *   refer to, and runs the daily offer pass; it never starts the tab nor
 *   waits for it. Once a pass ran and let go of the lock, the documents
 *   whose rows cannot be read are decided and lost canvases relisted, on
 *   their own (`createRelistAfterPass`: once the stream has caught up,
 *   holding no lock, never while the tab is inert). Its `onRefused` never
 *   throws: it adds the hash to the person's `meta.refusedFiles`, then tells
 *   the app's `onRefused` (`createRefusalRecorder`).
 * - `deviceId()` is the local kind's; `account` is `createSyncedAccount`'s
 *   (`pendingFor` from this device alone, `pending()` after the tab's push
 *   now and an offer pass, the registry's `notMine` and `legacySkipped`,
 *   `forget`, `recover`, and sign-out's primitives, `createTabSignOut`'s).
 *   The offer passes (`runOfferPass`) run one at a time
 *   (`createOfferPasses`), after an adoption, in `pending()` and in the
 *   daily cleanup pass; what one queued, the upload schedule sends, and one
 *   under way when the tab stops queues nothing after that. Its
 *   `forget` of this tab's person closes the tab with no reload, after a
 *   start-up that is opening the database has finished, and from then on
 *   this storage opens that person's database no more (a start-up refuses
 *   after its hold).
 * - While a sign-out keeps the tab inert (its own, from `beginSignOut` until
 *   `cancelSignOut`; another tab's, from `signing-out` until
 *   `sign-out-canceled` or the reload) it takes no edit (§12): `lease`
 *   throws, and `create`, `rename`, `remove` and `adopt` reject, writing
 *   nothing. `rename`, `remove` and `adopt` ask again at their write, in the
 *   turn they queue it (`idle()` waits for neither while they compute it),
 *   so one begun before a sign-out writes nothing once the tab is inert. A
 *   sign-out first closes every canvas the tab has a session on
 *   (`closeFlowCanvas`, then each session's `whenClosed`: its editor
 *   unmounts, saving its last edit, and releases its lease), and its end
 *   reopens the ones it closed itself (`reopenFlowCanvas`; one a Replace or
 *   a delete had closed already is left to it), so no lease is left to
 *   write once it counts (`createTabSignOut`). The
 *   saves and history writes of leases it already holds, and their
 *   documents' rows, still go: `idle()` flushes them. A tab that lets go for
 *   another tab's sign-out once that `idle()` is clean is stopped first
 *   (`stopTab`), so nothing it does before its reload writes a row, and
 *   from then on its reads answer nothing (`untilLetGo`). While a sign-out
 *   keeps the tab inert (its own, or another tab's it heard), `lastOpened`
 *   and `setLastOpened` answer only once it is canceled, and never for one
 *   that goes on (`afterSignOut`), so a canvas route that loads meanwhile
 *   opens nothing until then.
 */
export function createSyncedFlowStorage(
  options: SyncedFlowStorageOptions
): SyncedFlowStorage {
  const { localStorage, locks, now, person, remote, fields } = options;
  // Wrapped: a browser's setTimeout called as a method of another object
  // throws "Illegal invocation".
  const timers: StorageTimers = options.timers ?? {
    start: (run, ms) => {
      const handle = setTimeout(run, ms);
      return () => clearTimeout(handle);
    },
  };
  if (options.localOnly !== undefined) {
    return createLocalSyncedFlowStorage(options, options.localOnly, timers);
  }
  const isOnline = options.isOnline ?? (() => navigator.onLine);
  const device = options.device ?? (() => SYNC_OTHER_DEVICE);
  const reload = options.reload ?? (() => location.reload());
  const channel = options.channel ?? ((name) => new BroadcastChannel(name));
  /** Aborted by `close()`: a wait for the editing lock leaves the line. */
  const stopped = new AbortController();
  /** The person, once `person()` resolved here. */
  let resolvedPerson: string | null = null;
  const personOf = async (): Promise<string> => {
    const personId = await person();
    resolvedPerson = personId;
    return personId;
  };
  /**
   * The person when `person()` has resolved by the end of the current task
   * (once the session knows them, its answer settles within microtasks),
   * else null, one task later: `pending()` answers zeros, checked, at once
   * before the person resolves (§7), as on the signed-out page, and counts
   * on a page whose first use it is.
   */
  const personIfResolved = (): Promise<string | null> => {
    if (resolvedPerson !== null) {
      return Promise.resolve(resolvedPerson);
    }
    let timer: ReturnType<typeof setTimeout> | undefined;
    const notYet = new Promise<null>((resolve) => {
      timer = setTimeout(() => resolve(null), 0);
    });
    return Promise.race([personOf(), notYet]).finally(() => {
      clearTimeout(timer);
    });
  };
  /** Called once a start-up parked: a sign-out holds or waits for the editing lock, and that start-up never answers (§12). */
  let parked: () => void = () => undefined;
  const whenParked = new Promise<null>((resolve) => {
    parked = () => resolve(null);
  });
  const editing = createEditingLock({
    locks,
    reload,
    signal: stopped.signal,
    channel,
  });

  const $status = atom<SyncStatus>(INITIAL_SYNC_STATUS);
  const listListeners = new Set<() => void>();
  const refusedListeners = new Set<(docId: string) => void>();
  const deletedListeners = new Set<(canvasId: string) => void>();
  /** The note's answers (versions spec §2): one no listener took is kept for the first. */
  const versionsSaved = createVersionsSavedListeners();
  let tab: SyncedTab | null = null;
  let starting: Promise<SyncedTab> | null = null;
  let closed = false;
  /** The tab was closed (`close()`, or `forget` of its person): its connection answers nothing more. */
  let tabStopped = false;
  /**
   * The tab let go for another tab's sign-out (`signOut.stop`): until its
   * reload its reads answer nothing (`untilLetGo`), so a loader that runs
   * meanwhile waits for the reload instead of failing on the closed
   * database (§12).
   */
  let stoppedForSignOut = false;
  /** Aborted when the tab is closed: a relist waiting for the stream to catch up gives up. */
  const tabStop = new AbortController();
  /** The person whose start-up holds the editing lock and opens their database, until it answers. */
  let openingFor: string | null = null;
  /** People this storage's `forget` forgot: it opens their database no more. */
  const forgottenHere = new Set<string>();
  /** Creates that have not queued their entry yet: `idle()` waits for them (§7). */
  const creating = new Set<Promise<unknown>>();
  /** Canvases this tab removed: their deletion never fires `onCanvasDeleted` here (§8, §12). */
  const removedHere = new Set<string>();
  /**
   * Canvases this tab heard deleted (`onCanvasDeleted`): a deletion's close
   * is for good, so no closer reopens one (a Replace's end, a delete's or a
   * sign-out's reopen; §12).
   */
  const heardDeleted = new Set<string>();
  /** Canvases whose live copy this tab wrote rows for since its last write of their `editedAt` and `nodeCount` (§7). */
  const wroteRows = new Set<string>();
  /**
   * Canvases whose live copy queued rows in the current turn, not yet in
   * `wroteRows`: a microtask moves them there. A ledger write queues its
   * patch's rows and calls `save` in one turn (§6), so a `save` marked
   * `heartbeat` takes its canvas's rows of this turn as its own, and they
   * never count (§7, §10); any other `save` counts them at once.
   */
  const turnRows = new Set<string>();
  /** `fields()`, resolved once; `save` reads it synchronously (a lease follows a `load`, which resolved it). */
  let classifier: FieldClassifier | null = null;
  let classifying: Promise<FieldClassifier> | null = null;

  const classifierOf = (): Promise<FieldClassifier> => {
    if (classifier !== null) {
      return Promise.resolve(classifier);
    }
    classifying ??= fields().then(
      (resolved) => {
        classifier = resolved;
        return resolved;
      },
      (error: unknown) => {
        classifying = null;
        throw error;
      }
    );
    return classifying;
  };

  /** The tab, once up; a lease, its session and its saves come after a `load`, which started it. */
  const upTab = (): SyncedTab => {
    if (tab === null) {
      throw new Error(
        "The synced kind's tab is not up: a canvas is loaded before it is leased (sync spec §7)"
      );
    }
    return tab;
  };

  /** What a write refused in the inert state rejects with (§12: a tab under a sign-out takes no edit). */
  const inertRefusal = (what: string): Error => new TabInertError(what);

  /** Throws `inertRefusal` while this tab is inert (`createTabSignOut`). */
  const refuseWhileInert = (what: string): void => {
    if (signOut.inert()) {
      throw inertRefusal(what);
    }
  };
  const refuseCanvasMutation = (what: string): void => {
    refuseWhileInert(what);
    if (options.generation?.isReadOnly?.()) {
      throw new NotCanvasWriterError(
        `Cannot ${what} while the canvas is read-only`
      );
    }
  };

  const closingPresence = new Map<string, Promise<void>>();
  const copies = createCanvasCopies({
    timers,
    close: (canvasId, doc) => {
      const current = tab;
      if (current === null) {
        return;
      }
      closeCanvasCopy(current.live, canvasId, doc);
      const { presence } = current;
      if (presence !== undefined) {
        // Other tabs must not Replace a just-closed copy while its last
        // rows are still in our write queue.
        const closing = current.queue
          .idle({ throughRetries: true })
          .then(async ({ failed }) => {
            if (!failed) {
              await presence.forget(canvasId, () => isOpenHere(canvasId));
            }
          });
        closingPresence.set(canvasId, closing);
        closing.then(() => {
          if (closingPresence.get(canvasId) === closing) {
            closingPresence.delete(canvasId);
          }
        });
      }
    },
  });

  /** On becoming owner: every committed row the canvas's copies lack (another tab may have written them since `load`). */
  const bringUp = async (canvasId: string): Promise<void> => {
    const { live, database } = upTab();
    for (const docId of [
      canvasDocId(canvasId),
      ...historyCopiesOf(live, canvasId),
    ]) {
      const doc = live.get(docId);
      if (doc !== null) {
        await bringLiveCopyUpToRows(
          database.db.transaction(SYNC_ROWS_STORE),
          docId,
          doc
        );
      }
    }
  };

  /**
   * The entry's `editedAt` and `nodeCount`, written together only when this
   * tab wrote canvas rows since its last write of them and the entry's
   * `editedAt` is more than `LIST_EDITED_WRITE_MS` old, or the node count
   * changed (§7). Its row is queued in this turn; answers its commit, which
   * waits through a failing batch's retries (the row may land in a later
   * batch than the overlay), or null when none is due.
   */
  const writeEditedIfDue = (
    current: SyncedTab,
    canvasId: string,
    nodeCount: number
  ): Promise<void> | null => {
    const list = current.live.get(LIST_DOC_ID);
    if (!wroteRows.has(canvasId) || list === null) {
      return null;
    }
    const read = readCanvasListEntry(
      canvasId,
      list.getMap<unknown>(LIST_CANVASES).get(canvasId)
    );
    const at = now();
    if (
      !("entry" in read) ||
      (at - read.entry.editedAt <= LIST_EDITED_WRITE_MS &&
        nodeCount === read.entry.nodeCount)
    ) {
      return null;
    }
    wroteRows.delete(canvasId);
    return current.live.write(LIST_DOC_ID, (doc) =>
      writeCanvasListEdited(doc, canvasId, { editedAt: at, nodeCount })
    );
  };

  /**
   * Each canvas's newest save until it is stored: settles once the saves of
   * the canvas before it settled and then its own list row's commit, when
   * it queued one; true when that row committed (or there was none). An
   * earlier save's list row can land in a later batch than this save's
   * overlay, so the newest waits for the saves before it.
   */
  const newestSaves = new Map<string, Promise<boolean>>();

  /**
   * The owner's save (§7): the overlay joins the batch holding the canvas's
   * rows queued before it, and the list fields, when due, follow; both are
   * queued before anything is awaited, so a ledger write's patch, queued in
   * the same turn, commits with them. Resolves when they committed; rejects
   * at once when a batch fails before they did (the overlay's, the list
   * row's, or one ahead of them; the list row's wait goes through the
   * queue's `untilFailure`), and with `CanvasDeletedError` once the canvas
   * is deleted. It becomes the canvas's newest save. A save marked
   * `heartbeat` (§10) queues no list fields, and the canvas's rows queued in
   * its turn, its ledger write's, never count.
   */
  const saveCanvas = (
    canvasId: string,
    snapshot: FlowCanvasSnapshot,
    options?: CanvasSaveOptions
  ): Promise<void> => {
    const current = upTab();
    const heartbeat = options?.heartbeat === true;
    if (turnRows.delete(canvasId) && !heartbeat) {
      wroteRows.add(canvasId);
    }
    if (classifier === null) {
      return Promise.reject(
        new Error(
          `Canvas ${canvasId} is saved before any load resolved fields()`
        )
      );
    }
    const overlay = current.queue.enqueueOverlay(
      canvasId,
      canvasOverlayOf(snapshot, classifier)
    );
    // A heartbeat's save moves no `editedAt` (§10); rows written earlier
    // stay counted for the next save.
    const listRow = heartbeat
      ? null
      : writeEditedIfDue(current, canvasId, snapshot.nodes.length);
    const stored = (listRow ?? Promise.resolve()).then(
      () => true,
      () => false
    );
    const earlier = newestSaves.get(canvasId);
    newestSaves.set(
      canvasId,
      earlier === undefined ? stored : earlier.then(() => stored)
    );
    const edited =
      listRow === null
        ? Promise.resolve()
        : current.queue.untilFailure(listRow);
    return Promise.all([overlay, edited]).then(() => undefined);
  };

  const sessions = createCanvasSessions({
    locks,
    queue: createRecordQueue(),
    isListed: async (id) =>
      (await listDoc(await started())).getMap(LIST_CANVASES).has(id),
    storedFingerprint: null,
    saveSnapshot: saveCanvas,
    now,
    lockName: (id) => canvasLockName(upTab().personId, id),
    allowsConcurrentWriters:
      options.generation === undefined
        ? undefined
        : () => tab !== null && generationSession(tab) !== null,
    isReadOnly:
      options.generation?.isReadOnlyAtOpen ?? options.generation?.isReadOnly,
    histories: (input) =>
      createSyncedHistories({ ...input, live: upTab().live }),
    documents: {
      take: copies.take,
      beforeOwner: bringUp,
      closed: (canvasId, document) => {
        copies.closed(canvasId, document);
        return closingPresence.get(canvasId);
      },
    },
  });
  const stopEditingMode = options.generation?.onEditingModeChange?.((mode) => {
    sessions.setEditingMode(mode, () => {
      // A registered flush starts synchronously while the old lease can
      // still write. Its queued rows and save failure retain their lifecycle.
      idle().catch(() => undefined);
    });
  });

  /**
   * Whether this tab has the canvas open: a session, or a copy `load` keeps.
   * The client's deletion handler judges by it, and so do the device's
   * sweeps, which leave such a canvas alone.
   */
  const isOpenHere = (canvasId: string): boolean =>
    sessions.isOpen(canvasId) || copies.isOpen(canvasId);

  const isOpenOrSavingHere = (canvasId: string): boolean =>
    isOpenHere(canvasId) || closingPresence.has(canvasId);

  const whenCanvasClosed = async (canvasId: string): Promise<void> => {
    await sessions.whenClosed(canvasId);
    await closingPresence.get(canvasId);
  };

  const openElsewhere = async (
    current: SyncedTab,
    canvasId: string
  ): Promise<boolean> =>
    (await sessions.openElsewhere(canvasId)) ||
    (await current.presence?.openElsewhere(canvasId)) === true;

  /** User maintenance may discard an untaken loader copy, never a live editor. */
  const withUserMaintenance = async <T>(
    current: SyncedTab,
    canvasId: string,
    task: (check?: CheckCanvasMaintenance) => Promise<T>
  ) => {
    const underCanvasLock = () =>
      withCanvasLockIfAvailable(
        locks,
        canvasId,
        () => task(),
        canvasLockName(current.personId, canvasId)
      );
    if (current.presence === undefined) {
      return await underCanvasLock();
    }
    const result = await current.presence.withMaintenance(
      canvasId,
      async (check) => {
        if (sessions.isOpen(canvasId) || closingPresence.has(canvasId)) {
          return { ran: false } satisfies { ran: false };
        }
        copies.discard(canvasId);
        return await withWebLockIfFree(
          locks,
          canvasLockName(current.personId, canvasId),
          () => task(check)
        );
      }
    );
    return result.ran ? result.value : result;
  };

  /**
   * The write queue's report of the canvases whose newest overlay a batch
   * committed (sync spec §7: "a failing batch that is retried and commits
   * later is the save succeeding late"). The canvas's newest save is stored
   * once its list row, when it queued one, and every earlier save's still
   * waiting, have committed too; then the canvas's save failure ends
   * (`sessions.saveLanded`). A save made since is the newest then, and its
   * own writes decide.
   */
  const overlaysCommitted = (canvasIds: readonly string[]): void => {
    for (const canvasId of canvasIds) {
      const newest = newestSaves.get(canvasId);
      newest?.then((stored) => {
        if (stored && newestSaves.get(canvasId) === newest) {
          newestSaves.delete(canvasId);
          sessions.saveLanded(canvasId);
        }
      });
    }
  };

  const stopTab = (current: SyncedTab): void => {
    if (!tabStopped) {
      tabStopped = true;
      tabStop.abort();
      protection.close();
      current.close();
    }
  };

  const generationSession = (current: SyncedTab) => {
    const session = options.generation?.session();
    const { world, caughtUp } = current.client.$status.get();
    return !tabStopped &&
      isOnline() &&
      caughtUp &&
      world.kind === "ok" &&
      session?.personId === current.personId &&
      session.world === world.name &&
      !session.signal.aborted
      ? session
      : null;
  };

  const protectionConfig = options.generation?.protectedOutbox;
  const isProtectedOwner = (personId: string) =>
    protectionConfig?.isCurrentPerson(personId) === true;
  const mayReadProtected = (current: SyncedTab, world: string) => {
    const status = current.client.$status.get();
    return (
      tab === current &&
      !tabStopped &&
      !signOut.inert() &&
      isProtectedOwner(current.personId) &&
      status.world.kind === "ok" &&
      status.world.name === world
    );
  };
  const matchesProtectedWorld = (current: SyncedTab, world: string) => {
    return (
      mayReadProtected(current, world) &&
      current.client.$status.get().writesParked !== true
    );
  };
  const mayQueueProtected = (current: SyncedTab, world: string) =>
    matchesProtectedWorld(current, world) &&
    options.generation?.isReadOnly?.() !== true;
  const protection = createSyncedGenerationProtection({
    get indexedDB() {
      return options.indexedDB ?? indexedDB;
    },
    localStorage,
    locks,
    session: generationSession,
    mayQueue: mayQueueProtected,
    mayRead: mayReadProtected,
    mayOpen: (current, scope) =>
      protectionConfig?.allowOpening === true &&
      protectionConfig.authenticateOpen(scope) &&
      isOnline() &&
      current.client.$status.get().caughtUp &&
      matchesProtectedWorld(current, scope.world),
    onVersionChange: reload,
    readLocalMedia: (_world, hash) => getAsset(mediaStores, hash),
    beforeEnqueueLock: async ({ intent }) => {
      const current = upTab();
      const saved = await sessions.idle();
      const written = await current.queue.idle();
      if (
        saved.failed ||
        written.failed ||
        !sessions.isOwner(intent.canvasId)
      ) {
        throw new Error("The generation target has not been saved");
      }
    },
    beforeEnqueue: async ({ intent }) => {
      const current = upTab();
      if (
        !(
          sessions.isOwner(intent.canvasId) &&
          (await readCommittedGenerationTarget(current.database.db, intent))
        )
      ) {
        throw new Error(
          "The generation target changed before the command was saved"
        );
      }
    },
  });

  const generationGuard = (current: SyncedTab) =>
    createCanvasGenerationGuard({
      current,
      locks,
      indexedDB: options.indexedDB ?? indexedDB,
      localStorage,
      enabled: (world) =>
        protectionConfig?.allowOpening === true &&
        protection.local(current) !== null &&
        mayQueueProtected(current, world),
      mayWrite: () =>
        !(tabStopped || signOut.inert()) &&
        isProtectedOwner(current.personId) &&
        protection.mayGuard(current) &&
        current.client.$status.get().writesParked !== true &&
        options.generation?.isReadOnly?.() !== true,
    });

  /**
   * The start-up's hold of the editing lock (§12), and this storage's rule
   * that a person its `forget` forgot never has their database opened here
   * again. A start-up that passes is `openingFor` its person until it
   * answers, so a `forget` arriving meanwhile waits for it, then closes it.
   */
  const holdEditing = async (
    personId: string
  ): Promise<EditingHold | "signing-out"> => {
    const hold = await editing.hold(personId);
    if (hold === "signing-out") {
      parked();
      return hold;
    }
    if (forgottenHere.has(personId)) {
      hold.release();
      throw new Error(
        `flow: ${personId}'s database was forgotten in this page, and is not opened again`
      );
    }
    openingFor = personId;
    return hold;
  };

  /** `forget`'s first step for this storage (§6): its own tab, when it is the person's, closes with no reload. */
  const closeOwnTab = async (
    personId: string,
    { forGood }: { forGood: boolean }
  ): Promise<void> => {
    if (forGood) {
      forgottenHere.add(personId);
    }
    if (openingFor === personId && starting !== null) {
      await starting.then(
        () => undefined,
        () => undefined
      );
    }
    if (tab !== null && tab.personId === personId) {
      stopTab(tab);
    }
  };

  const started = (): Promise<SyncedTab> => {
    starting ??= personOf()
      .then((personId) =>
        startSyncedTab({
          personId,
          recover: async () => {
            await account.recover(await options.signedIn());
          },
          holdEditing: () => holdEditing(personId),
          indexedDB: options.indexedDB ?? indexedDB,
          localStorage,
          locks,
          now,
          timers,
          isOnline,
          canvasPresence:
            options.generation === undefined
              ? undefined
              : { mayEdit: tabMayEdit },
          canEnqueueGeneration: (world, operation) =>
            protectionConfig === undefined &&
            !signOut.inert() &&
            (operation !== "submit" ||
              (tab !== null && generationSession(tab)?.world === world)),
          remote,
          channel,
          reload,
          isOwner: sessions.isOwner,
          sessions: {
            isOpen: isOpenOrSavingHere,
            whenClosed: async (canvasId) => {
              await whenCanvasClosed(canvasId);
              await copies.whenClosed(canvasId);
            },
          },
          removedHere: (canvasId) => removedHere.has(canvasId),
          device,
          onListChange: () => emit(listListeners, undefined),
          onChangeRefused: (docId) => emit(refusedListeners, docId),
          onCanvasDeleted: (canvasId) => {
            heardDeleted.add(canvasId);
            emit(deletedListeners, canvasId);
          },
          onVersionsSaved: versionsSaved.emit,
          onSignOut: (type) => signOut.heard(type),
          onOverlaysCommitted: overlaysCommitted,
        })
      )
      .then(
        (startedTab) => {
          openingFor = null;
          if (closed) {
            stopTab(startedTab);
          }
          tab = startedTab;
          startedTab.live.onLocalRows((docId) => {
            const parsed = parseDocId(docId);
            if (parsed?.kind !== "canvas") {
              return;
            }
            if (turnRows.size === 0) {
              queueMicrotask(() => {
                for (const canvasId of turnRows) {
                  wroteRows.add(canvasId);
                }
                turnRows.clear();
              });
            }
            turnRows.add(parsed.canvasId);
          });
          startedTab.client.$status.subscribe((status) => {
            $status.set(status);
          });
          return startedTab;
        },
        (error: unknown) => {
          openingFor = null;
          starting = null;
          throw error;
        }
      );
    return starting;
  };

  /**
   * The tab, started when it is not up; null once a start-up parked (a
   * sign-out holds the editing lock, §12), whose `started()` never answers:
   * what must not wait for a reload asks here.
   */
  const tabUnlessParked = (): Promise<SyncedTab | null> =>
    Promise.race([started(), whenParked]);

  /**
   * `read`, answering only while the tab has not stopped for another tab's
   * sign-out (`stoppedForSignOut`): asked after the let-go, or asked before
   * it and answering after it (a list waiting offline for the stream's
   * open), it reads the closed database and waits for the reload instead of
   * answering, as a parked start-up answers nothing (§12).
   */
  const untilLetGo =
    <A extends unknown[], T>(read: (...args: A) => Promise<T>) =>
    (...args: A): Promise<T> =>
      new Promise<T>((resolve, reject) => {
        read(...args).then(
          (value) => {
            if (!stoppedForSignOut) {
              resolve(value);
            }
          },
          (error: unknown) => {
            if (!stoppedForSignOut) {
              reject(error);
            }
          }
        );
      });

  /** The canvas's live copy, opened anew if the one `open` answered was closed meanwhile. */
  const openCanvasCopy = async (
    current: SyncedTab,
    canvasId: string
  ): Promise<Y.Doc> => {
    const docId = canvasDocId(canvasId);
    const doc = await current.live.open(docId);
    return doc.isDestroyed ? await current.live.open(docId) : doc;
  };

  /** This tab's loads so far: each answers `SYNCED_FINGERPRINT:<n>`, naming itself, so a lease takes that load's `loaded` (`createCanvasCopies`). */
  let loads = 0;

  /**
   * After its wait for currency (whose own `deleted` answer runs the deletion
   * handler first), a canvas in the `deleted` store, owed or not, answers
   * `waiting` (versions spec §2, "Opening an owed or deleted canvas"): its
   * rows and overlay are not read and no live copy opens, so an owed canvas
   * never opens editable, nor a deleted one empty (`absent`).
   */
  const load = async (canvasId: string): Promise<LoadedCanvasRead> => {
    const current = await started();
    const fieldsOf = await classifierOf();
    const currency = await current.client.whenCanvasCurrent(canvasId);
    // A readable canvas may arrive before account-wide catch-up. Its lease
    // opens as a reader while the transport is still choosing a writer mode.
    if (options.generation?.onEditingModeChange) {
      await sessions.whenEditingModeSettled(canvasId);
    }
    const read = () => loadAtCurrency(current, canvasId, fieldsOf, currency);
    return current.presence === undefined
      ? await read()
      : await current.presence.open(canvasId, read, () => isOpenHere(canvasId));
  };

  const loadAtCurrency = async (
    current: SyncedTab,
    canvasId: string,
    fieldsOf: FieldClassifier,
    currency: Awaited<ReturnType<SyncHandle["whenCanvasCurrent"]>>
  ): Promise<LoadedCanvasRead> => {
    if (
      await isCanvasDeleted(
        current.database.db.transaction(SYNC_DELETED_STORE),
        canvasId
      )
    ) {
      return { kind: "waiting" };
    }
    const held = await readHeldCanvas(
      current.database.db,
      current.queue,
      canvasId
    );
    const doc = await openCanvasCopy(current, canvasId);
    // `load` always opens the live copy, even for a canvas it answers
    // absent, so the lease carries it and the first edits become rows.
    const lists = readCanvasSnapshot(doc, fieldsOf);
    loads += 1;
    const fingerprint = `${SYNCED_FINGERPRINT}:${loads}`;
    copies.loaded(canvasId, fingerprint, {
      doc,
      loaded: { ...lists, viewport: null },
    });
    if (!held.rows && held.overlay === null) {
      const entries = (await listDoc(current)).getMap(LIST_CANVASES);
      if (currency === "current") {
        const listed = readCanvasListEntry(canvasId, entries.get(canvasId));
        if ("entry" in listed && listed.entry.nodeCount === 0) {
          current.client.confirmEmptyCanvas(canvasId);
        }
      }
      return currency === "copy" && entries.has(canvasId)
        ? { kind: "waiting" }
        : { kind: "absent" };
    }
    return {
      kind: "present",
      value: {
        snapshot: withCanvasOverlay(lists, held.overlay, fieldsOf),
        fingerprint,
      },
    };
  };

  /** A history document as stored, for an export: absent while it holds nothing, else its record unvalidated; one that cannot be read is left out. */
  const readHistoryForExport = async (
    current: SyncedTab,
    docId: string,
    docKind: HistoryDocKind
  ): Promise<{ record: unknown } | null> => {
    const open = current.live.get(docId);
    const doc =
      open ??
      (await loadDocWithQueuedRows(current.database.db, current.queue, docId));
    try {
      if (
        doc.getMap<unknown>(HISTORY_FIELDS).size === 0 &&
        doc.getMap<unknown>(HISTORY_VERSIONS).size === 0
      ) {
        return null;
      }
      return { record: readHistoryDoc(doc, docKind) };
    } catch (error) {
      console.warn(`flow: ${docId} cannot be read for the export`, error);
      return null;
    } finally {
      if (open === null) {
        doc.destroy();
      }
    }
  };

  const readForExport = async (
    canvasId: string
  ): Promise<Read<CanvasForExport>> => {
    const current = await started();
    if ((await current.client.whenCanvasCurrent(canvasId)) !== "current") {
      return { kind: "unreadable", reason: CANVAS_NOT_CURRENT_REASON };
    }
    const loaded = await load(canvasId);
    if (loaded.kind === "waiting") {
      return { kind: "unreadable", reason: CANVAS_WAITING_REASON };
    }
    if (loaded.kind !== "present") {
      return loaded;
    }
    const { snapshot } = loaded.value;
    const histories: CanvasForExport["histories"] = {
      llm: {},
      textEditor: {},
      chat: {},
    };
    for (const node of snapshot.nodes) {
      for (const { kind, docKind, docId, key } of HISTORY_EXPORTS) {
        const read = await readHistoryForExport(
          current,
          docId(canvasId, node.id),
          docKind
        );
        if (read !== null) {
          histories[kind][key(canvasId, node.id)] = read.record;
        }
      }
    }
    return { kind: "present", value: { snapshot, histories } };
  };

  /** Under the canvas's lock: 3.1's checks, then the flag and the list's removal as one batch, then the `deleted` store. */
  const removeUnderLock = async (
    current: SyncedTab,
    fieldsOf: FieldClassifier,
    canvasId: string,
    checkMaintenance?: CheckCanvasMaintenance
  ): Promise<RemoveResult> => {
    const { db } = current.database;
    const list = await listDoc(current);
    if (!list.getMap<unknown>(LIST_CANVASES).has(canvasId)) {
      return { removed: false, reason: "not-found" };
    }
    // A media job ledger entry is the only record of a job that may still
    // bill or deliver, so its canvas stays: read as `load` gives it.
    const held = await readHeldCanvas(db, current.queue, canvasId);
    const docId = canvasDocId(canvasId);
    const open = current.live.get(docId);
    const doc = open ?? (await loadDocWithQueuedRows(db, current.queue, docId));
    const snapshot = withCanvasOverlay(
      readCanvasSnapshot(doc, fieldsOf),
      held.overlay,
      fieldsOf
    );
    const pending =
      options.generation !== undefined &&
      (await readPendingGenerationTargets(
        db.transaction(generationCommandStores(db)),
        current.personId,
        canvasId,
        doc
      ));
    if (open === null) {
      doc.destroy();
    }
    if (
      pending ||
      snapshot.nodes.some((node) => hasMediaLedgerEntries(node.data))
    ) {
      return { removed: false, reason: "has-media-jobs" };
    }
    // Asked again in the turn the rows are queued: a sign-out that began
    // while this read lets the tab go before anything is written (§12).
    refuseCanvasMutation("remove");
    const flag = deletionFlagUpdate();
    const removal = listRemovalUpdate(list, canvasId);
    // Before the push carrying the flag can be answered: this tab's own
    // deletion never shows "This canvas was deleted".
    removedHere.add(canvasId);
    // One call of two rows: never split across batches.
    const rows: DeviceRow[] = [
      {
        docId,
        rowKey: localRowKey(now(), crypto.randomUUID()),
        bytes: flag,
        acked: false,
        sharedOrigin: "native",
      },
      {
        docId: LIST_DOC_ID,
        rowKey: localRowKey(now(), crypto.randomUUID()),
        bytes: removal,
        acked: false,
        sharedOrigin: "native",
      },
    ];
    try {
      await current.queue.enqueueRows(
        rows,
        checkMaintenance === undefined
          ? undefined
          : async (tx) => {
              await checkMaintenance(tx);
              const { doc: committed } = await loadDocFromRows(tx, docId, {
                held: true,
              });
              try {
                if (
                  hasProtectedGeneration(committed) ||
                  (await readPendingGenerationTargets(
                    tx,
                    current.personId,
                    canvasId,
                    committed
                  ))
                ) {
                  refuseReplace(canvasId, "generation-active");
                }
              } finally {
                committed.destroy();
              }
            }
      );
    } catch (error) {
      if (checkMaintenance !== undefined) {
        removedHere.delete(canvasId);
      }
      if (
        error instanceof CanvasReplaceRefusedError &&
        error.refusal === "generation-active"
      ) {
        return { removed: false, reason: "has-media-jobs" };
      }
      throw error;
    }
    await inRowsTransaction(
      db,
      (tx) => markCanvasDeleted(tx, canvasId, now()),
      [SYNC_DELETED_STORE]
    ).catch((error: unknown) => {
      console.warn(
        `flow: canvas ${canvasId} could not be marked deleted here; the server's answer to its flag marks it`,
        error
      );
    });
    // Written straight as rows, so this tab's open copies get them as a
    // relay would; the other tabs get them through the relay.
    applyToLiveCopy(current.live, docId, flag);
    applyToLiveCopy(current.live, LIST_DOC_ID, removal);
    return { removed: true };
  };

  /**
   * A create up to its entry queued (§7): the canvas's rows and overlay
   * committed, then the entry written to the list's live copy. Answers the
   * entry's meta and its row's commit; rejects when the canvas's batch fails,
   * and then no entry is written.
   */
  const queueCreate = async (
    input: Parameters<SyncedFlowStorage["canvases"]["create"]>[0]
  ): Promise<{ entry: CanvasMeta; committed: Promise<void> }> => {
    refuseCanvasMutation("create");
    const seed =
      input?.snapshot === undefined
        ? null
        : { snapshot: input.snapshot, classifier: await classifierOf() };
    const startedTab = await started();
    const list = await listDoc(startedTab);
    refuseCanvasMutation("create");
    const id = crypto.randomUUID();
    const createdAt = now();
    let update =
      seed === null ? null : canvasDocUpdate(seed.snapshot, seed.classifier);
    if (update === null && options.remote.replaceSharedCanvas !== undefined) {
      const empty = loadDoc("canvas", []);
      empty.getMap(CANVAS_META).set("createdAt", createdAt);
      update = Y.encodeStateAsUpdate(empty);
      empty.destroy();
    }
    // The canvas's rows and its overlay first, in one turn, so the
    // overlay joins their batch; the entry only once they committed, so
    // a create that rejects lists nothing. Their batch failing rejects
    // the overlay at once; they stay queued and commit on the retry,
    // listed by nothing.
    const canvas: Promise<void>[] = [];
    if (update !== null) {
      canvas.push(
        startedTab.queue.enqueueRows([
          {
            docId: canvasDocId(id),
            rowKey: localRowKey(now(), crypto.randomUUID()),
            bytes: update,
            acked: false,
            sharedOrigin: "new_canvas",
          },
        ])
      );
    }
    canvas.push(
      startedTab.queue.enqueueOverlay(
        id,
        seed === null
          ? EMPTY_CANVAS_OVERLAY
          : canvasOverlayOf(seed.snapshot, seed.classifier)
      )
    );
    await Promise.all(canvas);
    refuseCanvasMutation("create");
    // Named now, in the entry's turn, so two creates never take one name.
    const name = input?.name ?? nextCanvasName(readCanvasList(list));
    const committed = startedTab.live.write(LIST_DOC_ID, (doc) =>
      addCanvasListEntry(doc, {
        id,
        name,
        createdAt,
        editedAt: createdAt,
        nodeCount: seed?.snapshot.nodes.length ?? 0,
      })
    );
    return {
      entry: { id, name, createdAt, updatedAt: createdAt },
      committed,
    };
  };

  /**
   * `idle()`: the sessions' flushes run first, in this turn, so their saves'
   * overlays join the batches the queue's `idle()` starts. A batch failing
   * answers at once (§6), even while a history write the sessions wait for
   * waits on it through its retries (a rejection of either wait is answered
   * as a failure too). It does not wait for an adoption still computing its
   * rows (Replace runs it inside `adopt`).
   */
  const idle = async (): Promise<{ failed: boolean }> => {
    if (tab === null) {
      return { failed: false };
    }
    const { queue, generationOutbox } = tab;
    const saving = sessions.idle();
    const writing = queue.idle();
    // A create in flight queues its entry only once its canvas's batch
    // committed: waited for, then that batch started at once too.
    const entries = Promise.allSettled([...creating]).then(() => queue.idle());
    return await queue
      .untilFailure(
        Promise.all([
          saving,
          writing,
          entries,
          generationOutbox.idle(),
          protection.idle(),
        ])
      )
      .then(
        ([saved, written, entered, commands, protectedCommands]) => ({
          failed:
            saved.failed ||
            written.failed ||
            entered.failed ||
            commands.failed ||
            protectedCommands.failed,
        }),
        () => ({ failed: true })
      );
  };

  /**
   * An adoption's batch (sync spec §7, "Adopting a canvas", steps 2 and 3):
   * one adoption batch of the write queue holding the rows, the overlay
   * (`canvasOverlayOf`) and `movedFrom` (it raises `offerDue`); a failed one
   * leaves the queue and rejects, having written and sent nothing. Once it
   * commits, each update is applied to this tab's open copy of its document
   * under `REMOTE_ORIGIN` (no row), since a live copy that opens leaves an
   * adoption's queued batch out (§6). A copy still opening needs nothing: a
   * load whose read began before the batch's transaction finishes first and
   * keeps its copy in the task its reads answered, so the copy is open by
   * the commit; a load that began after reads the committed rows. Relay and
   * push are the client's `committed`. Like `create`, it fires no list
   * listener of this tab. It asks whether the tab is inert again in the turn
   * it queues the batch, so a sign-out that began while the rows were
   * computed refuses it, writing nothing (§12).
   */
  const writeAdoption = async (
    current: SyncedTab,
    fieldsOf: FieldClassifier,
    input: AdoptInput,
    rows: DeviceRow[],
    checkBeforeWrite?: CheckCanvasMaintenance
  ): Promise<void> => {
    refuseCanvasMutation("adopt");
    await current.queue.enqueueAdoption({
      rows,
      overlay: {
        canvasId: input.canvasId,
        overlay: canvasOverlayOf(input.snapshot, fieldsOf),
      },
      beforeCommit: () => refuseCanvasMutation("adopt"),
      checkBeforeWrite,
      ...(input.movedFrom === undefined ? {} : { movedFrom: input.movedFrom }),
    });
    if (input.mode === "replace") {
      input.afterReplace?.();
    }
    for (const { docId, bytes } of rows) {
      applyToLiveCopy(current.live, docId, bytes);
    }
    // §11: the adoption raised offerDue; its files are offered now, and
    // `adopt` does not wait for the server's answer (a pass never rejects).
    offers.offer();
  };

  /**
   * `canvases.adopt` for a new canvas (sync spec §7, "Adopting a canvas"):
   * `fields()` first, then the refusals, which write nothing (a canvas in
   * the `deleted` store with `CanvasDeletedError`, read before any scratch
   * work; the batch's own check still stops one deleted meanwhile), then the
   * rows (`newCanvasAdoptionRows`, which refuses a history record a live
   * copy would read unreadable and an id the list holds), then its batch.
   * Nothing here asks for a lock: `legacy.moveOut` holds `flow:canvas-index`
   * while its `receive` adopts.
   */
  const adoptNew = async (input: AdoptInput): Promise<void> => {
    refuseCanvasMutation("adopt");
    const fieldsOf = await classifierOf();
    const current = await started();
    const { db } = current.database;
    if (
      await isCanvasDeleted(db.transaction(SYNC_DELETED_STORE), input.canvasId)
    ) {
      throw new CanvasDeletedError(input.canvasId);
    }
    const rows = await newCanvasAdoptionRows(
      { db, queue: current.queue, now, classifier: fieldsOf },
      input
    );
    await writeAdoption(current, fieldsOf, input, rows);
  };

  /**
   * Replace's refusals that need no close (sync spec §7, "Adopting a
   * canvas", step 1; §12, Import step 3), in its order: a canvas in the
   * `deleted` store; one not current (`whenCanvasCurrent` answers `copy`);
   * one open in another tab (`openElsewhere`, which, while this tab may hold
   * the lock itself, counts only a request waiting in line); one whose
   * document, or a history document of it this device holds, cannot be
   * loaded from its rows (`hasUnreadableCanvasRows`). That last one reads
   * every row of them, so it runs after the cheap checks, and after
   * `not-current`, whose rows may still be catching up.
   */
  const refusalBeforeClose = async (
    current: SyncedTab,
    canvasId: string,
    checkPresence = true
  ): Promise<ReplaceRefusal | null> => {
    if (
      await isCanvasDeleted(
        current.database.db.transaction(SYNC_DELETED_STORE),
        canvasId
      )
    ) {
      return "deleted";
    }
    if (checkPresence) {
      if ((await current.client.whenCanvasCurrent(canvasId)) !== "current") {
        return "not-current";
      }
      if (await openElsewhere(current, canvasId)) {
        return "open-elsewhere";
      }
    }
    if (await hasUnreadableCanvasRows(current.database.db, canvasId)) {
      return "unreadable";
    }
    if (
      protectionConfig !== undefined &&
      (await generationGuard(current).hasPending(canvasId))
    ) {
      return "generation-active";
    }
    const { db } = current.database;
    const tx = db.transaction([
      SYNC_ROWS_STORE,
      ...generationCommandStores(db),
    ]);
    const { doc } = await loadDocFromRows(tx, canvasDocId(canvasId), {
      held: true,
    });
    try {
      if (
        hasProtectedGeneration(doc) ||
        (await readPendingGenerationTargets(
          tx,
          current.personId,
          canvasId,
          doc
        ))
      ) {
        return "generation-active";
      }
    } finally {
      doc.destroy();
    }
    return null;
  };

  /** The drain (§7 step 1): `idle()` starts every queued batch; one that failed means a last change is not saved yet. */
  const refusalOfDrain = async (): Promise<ReplaceRefusal | null> =>
    (await idle()).failed ? "unsaved" : null;

  const refuseReplace = (
    canvasId: string,
    refusal: ReplaceRefusal | null
  ): void => {
    if (refusal === "deleted") {
      throw new CanvasDeletedError(canvasId);
    }
    if (refusal !== null) {
      throw new CanvasReplaceRefusedError(canvasId, refusal);
    }
  };

  /**
   * `canvases.adopt` with `mode: "replace"` (sync spec §7, "Adopting a
   * canvas"; §12, Import step 3): `fields()` first; the refusals that need
   * no close; the inert state asked again, in the turn it closes, so a
   * sign-out begun during those reads refuses it before it closes anything
   * (that sign-out closed the canvas itself, and its end reopens it); then,
   * open in this tab (its session), the canvas is closed in
   * place (`closeFlowCanvas`: its editor unmounts, saving its last edit and
   * releasing its lease), `idle()` so those writes commit, and `whenClosed`
   * (the session's close closes the canvas's live copy and its histories'),
   * and another tab is asked again now that this tab's session has closed;
   * then the drain, which must answer `{ failed: false }`. Only then are the
   * rows computed (`replaceCanvasAdoptionRows`) and written as one batch. A
   * lease that held the old copy is stale, so the remounted editor's route
   * reloads and `load` reads the replaced rows. Whatever the outcome, the
   * canvas is reopened (`reopenFlowCanvas`): the import may have closed it
   * before calling (§12), and reopening an id not closed changes nothing;
   * while a sign-out keeps the tab inert, only at that sign-out's end
   * (`signOut.reopenCanvas`), since a remounted editor could take no lease.
   * `idle()` does not wait for an adoption in flight, so calling it here
   * cannot wait for itself. Presence maintenance begins after the close and
   * flush, then excludes a racing open through the adoption commit.
   */
  const replaceCanvas = async (input: AdoptInput): Promise<void> => {
    const { canvasId } = input;
    try {
      refuseCanvasMutation("adopt");
      const fieldsOf = await classifierOf();
      const current = await started();
      refuseReplace(canvasId, await refusalBeforeClose(current, canvasId));
      // Asked again in the turn it closes: a sign-out begun during those
      // reads closed the canvas itself, and would reopen it under this
      // Replace (§12).
      refuseCanvasMutation("adopt");
      if (sessions.isOpen(canvasId)) {
        closeFlowCanvas(canvasId);
        await idle();
        await whenCanvasClosed(canvasId);
        if (await openElsewhere(current, canvasId)) {
          refuseReplace(canvasId, "open-elsewhere");
        }
      }
      refuseReplace(canvasId, await refusalOfDrain());
      const replaceUnderGuard = async (check?: CheckCanvasMaintenance) => {
        const prepare = () =>
          prepareCanvasReplacement(
            {
              db: current.database.db,
              queue: current.queue,
              now,
              classifier: fieldsOf,
            },
            input
          );
        const remote = options.remote.replaceSharedCanvas;
        const status = current.client.$status.get();
        let committed: Awaited<
          ReturnType<typeof commitSharedCanvasReplacement>
        > = null;
        if (remote !== undefined) {
          if (
            status.announcedScope === undefined ||
            status.world.kind !== "ok" ||
            status.announcedScope.world !== status.world.name
          ) {
            throw new CanvasReplaceRefusedError(canvasId, "not-current");
          }
          if (!(await current.client.sendCanvas(canvasId, 15_000))) {
            refuseReplace(canvasId, "not-current");
          }
          const signal = AbortSignal.timeout(90_000);
          const source =
            input.replacementSource ??
            sharedCanvasRevision([input.snapshot, input.histories]);
          committed = await commitSharedCanvasReplacement({
            db: current.database.db,
            remote,
            scope: status.announcedScope,
            canvasId,
            signal,
            source: input.replacementRecovery
              ? sharedCanvasRevision(["export-recovery", source])
              : source,
            recovery: input.replacementRecovery === true,
            prepare,
          });
        }
        if (input.replacementRecovery && committed === null) {
          refuseReplace(canvasId, "baseline-mismatch");
        }
        const rows = committed?.rows ?? (await prepare()).rows;
        await writeAdoption(current, fieldsOf, input, rows, async (tx) => {
          await check?.(tx);
          const { doc } = await loadDocFromRows(tx, canvasDocId(canvasId), {
            held: true,
          });
          try {
            if (
              hasProtectedGeneration(doc) ||
              (await readPendingGenerationTargets(
                tx,
                current.personId,
                canvasId,
                doc
              ))
            ) {
              refuseReplace(canvasId, "generation-active");
            }
          } finally {
            doc.destroy();
          }
        });
        await committed?.release();
      };
      const replace = async (check?: CheckCanvasMaintenance) =>
        protectionConfig === undefined
          ? await replaceUnderGuard(check)
          : await generationGuard(current).run(
              canvasId,
              undefined,
              () => refuseReplace(canvasId, "generation-active"),
              () => replaceUnderGuard(check)
            );
      if (current.presence === undefined) {
        await replace();
      } else {
        const result = await withUserMaintenance(
          current,
          canvasId,
          async (check) => {
            refuseReplace(
              canvasId,
              await refusalBeforeClose(current, canvasId, false)
            );
            await replace(check);
          }
        );
        if (!result.ran) {
          refuseReplace(canvasId, "open-elsewhere");
        }
      }
    } finally {
      // While a sign-out keeps the tab inert, at its end (§12).
      signOut.reopenCanvas(canvasId);
    }
  };

  // Read at every call. Only an id whose write storage refused is kept, so
  // the page keeps one id while nothing is stored.
  let unstoredDeviceId: string | null = null;

  const sync: SyncHandle = {
    $status,
    whenCanvasCurrent: untilLetGo(
      async (canvasId) =>
        await (await started()).client.whenCanvasCurrent(canvasId)
    ),
    whenListCurrent: untilLetGo(
      async () => await (await started()).client.whenListCurrent()
    ),
    onListChange: (listener) => subscribe(listListeners, listener),
    onChangeRefused: (listener) => subscribe(refusedListeners, listener),
    onCanvasDeleted: (listener) => subscribe(deletedListeners, listener),
    onVersionsSaved: versionsSaved.subscribe,
    versions: untilLetGo(
      async (canvasId) => await (await started()).client.versions(canvasId)
    ),
    deletedVersions: untilLetGo(
      async () => await (await started()).client.deletedVersions()
    ),
    restoreVersion: untilLetGo(async (request) => {
      const current = await started();
      return await current.client.restoreVersion(
        request,
        protectionConfig === undefined
          ? undefined
          : generationGuard(current).restore
      );
    }),
    restoreAsNew: untilLetGo(
      async (request) => await (await started()).client.restoreAsNew(request)
    ),
    sendCanvas: untilLetGo(
      async (canvasId, deadlineMs, options) =>
        await (await started()).client.sendCanvas(canvasId, deadlineMs, options)
    ),
    probeCanvas: untilLetGo(
      async (canvasId) => await (await started()).client.probeCanvas(canvasId)
    ),
    useServerWorld: untilLetGo(async () => {
      await (await started()).client.useServerWorld();
    }),
    connectivityChanged: () => {
      tab?.client.connectivityChanged();
    },
  };

  const deviceId = (): string => {
    const read = readDeviceId(localStorage, unstoredDeviceId);
    unstoredDeviceId = read.stored ? null : read.id;
    return read.id;
  };

  const mediaStores = createMediaStores(options.indexedDB);
  /**
   * The media's `onRefused` (§11): the hash joins the person's
   * `meta.refusedFiles` in the tab's database (the upload pass runs for the
   * person signed in, the tab's own; another person's is not written, and
   * logged), and then the app's `onRefused` hears it. A tab whose start-up
   * parked opens no database (§12), so it writes nothing there (logged): a
   * later offer pass offers the file again, and its next refusal is
   * recorded. It never throws, so the upload pass goes on.
   */
  const refusals = createRefusalRecorder({
    record: async (personId, hash) => {
      const current = await tabUnlessParked();
      if (current === null) {
        throw new Error(
          "a sign-out holds the editing lock, and this tab opens no database"
        );
      }
      if (current.personId !== personId) {
        throw new Error(`this tab's database is ${current.personId}'s`);
      }
      await addSyncRefusedFile(current.database.db, hash);
    },
    notify: options.onRefused,
  });

  const media = createLocalMedia({
    stores: mediaStores,
    localStorage,
    locks,
    now,
    mediaRemote: options.mediaRemote,
    isOnline,
    timers,
    onRefused: refusals.onRefused,
  });

  /**
   * The offer passes (§11), one at a time, over the tab's person's
   * documents: after an adoption commits, and inside `account.pending()`. A
   * tab not up, or closed, has nothing to read and cannot ask. A pass under
   * way when the tab stops (`close()`, `forget`'s `closeOwnTab`, or its
   * let-go for another tab's sign-out, `signOut.stop`) queues nothing after
   * that (`offerSignal`). What a pass queued, the upload
   * schedule sends (`sendQueued`: the fresh entries are due
   * `MEDIA_UPLOAD_AFTER_PUT_MS` later, so its timer is set for them).
   */
  const offerSignal = AbortSignal.any([stopped.signal, tabStop.signal]);
  const offers = createOfferPasses(async () => {
    const current = tab;
    if (current === null || tabStopped) {
      return { checked: false, queued: 0 };
    }
    const result = await runOfferPass({
      db: current.database.db,
      stores: mediaStores,
      remote: options.mediaRemote,
      locks,
      isOnline,
      now,
      personId: current.personId,
      signal: offerSignal,
    });
    if (result.queued > 0) {
      media.sendQueued();
    }
    return result;
  });

  const sendGeneration = async (
    current: SyncedTab,
    sendOptions?: { resume?: boolean; signal?: AbortSignal }
  ): Promise<{ nextAttemptAt: number | null }> => {
    const generation = options.generation;
    const session = generationSession(current);
    if (generation === undefined || session === null) {
      return { nextAttemptAt: null };
    }
    const protectedSender = protection.sender(current, session);
    if (protectionConfig !== undefined && protectedSender === null) {
      return { nextAttemptAt: null };
    }
    const signal = AbortSignal.any([
      session.signal,
      ...(sendOptions?.signal === undefined ? [] : [sendOptions.signal]),
      ...(protectedSender === null ? [] : [protectedSender.signal]),
    ]);
    return await sendGenerationCommands({
      outbox: protectedSender?.outbox ?? current.generationOutbox,
      session,
      remote: generation.remote,
      signal,
      verifiedSession: session.signal,
      resume: sendOptions?.resume,
      now,
      timers,
    });
  };

  /**
   * `account.pending()`'s questions to the server (§7): before the person
   * resolves, none (null); a tab whose start-up parked asks nothing and
   * answers unchecked, without waiting; otherwise the tab (started when it
   * is not up), its push now (`pushNow`, at most `SYNC_PENDING_PUSH_MS`),
   * then an offer pass and a bounded generation send.
   */
  const askServer = async (): Promise<{
    personId: string;
    checked: boolean;
  } | null> => {
    const personId = await personIfResolved();
    if (personId === null) {
      return null;
    }
    const current = await tabUnlessParked();
    if (current === null) {
      return { personId, checked: false };
    }
    await current.client.pushNow();
    const { checked } = await offers.offer();
    if (generationSession(current) !== null) {
      const deadline = new AbortController();
      const cancelDeadline = timers.start(
        () => deadline.abort(),
        SYNC_PENDING_PUSH_MS
      );
      try {
        await sendGeneration(current, {
          resume: true,
          signal: deadline.signal,
        });
      } catch (error) {
        console.warn(
          "flow: pending generation commands could not be sent",
          error
        );
      } finally {
        cancelDeadline();
      }
    }
    return {
      personId: current.personId,
      checked,
    };
  };

  /**
   * The tab's side of sign-out (§12): `beginSignOut`, `clearSignOut` and
   * `cancelSignOut` are the account's, and another tab's message reaches
   * `heard` through the tab channel.
   */
  const signOut = createTabSignOut({
    localStorage,
    locks,
    timers,
    editing,
    started,
    idle,
    canvases: {
      open: sessions.openIds,
      close: (canvasId) => {
        if ($flowClosedCanvases.get().has(canvasId)) {
          return false;
        }
        closeFlowCanvas(canvasId);
        return true;
      },
      reopen: (canvasId) => {
        if (!heardDeleted.has(canvasId)) {
          reopenFlowCanvas(canvasId);
        }
      },
      whenClosed: sessions.whenEditorClosed,
    },
    stop: () => {
      stoppedForSignOut = true;
      if (tab !== null) {
        stopTab(tab);
      }
    },
    reload,
  });

  /** Whether the tab takes edits: not once it is closed, nor while a sign-out keeps it inert (§12). */
  const tabMayEdit = (): boolean =>
    !(tabStopped || signOut.inert() || options.generation?.isReadOnly?.());

  /**
   * `read`, answering only once no sign-out keeps the tab inert
   * (`signOut.afterSignOut`): this tab's own, or another tab's this tab
   * heard and has not come back from. Asked while one keeps the tab inert,
   * or asked before it and answering during it, it answers after the cancel;
   * a sign-out that goes on, or one this tab let go for, reloads the page and
   * never answers it. The two
   * uses that open a canvas go through it, `lastOpened` (which canvas
   * `/flow` opens, or whether it creates one) and `setLastOpened` (the
   * canvas route's record of the canvas it opens), since an editor mounting
   * meanwhile could take no lease and a create is refused (§12). `list` and
   * `load` do not: Import reads them, and a tab signing out imports nothing,
   * at once.
   */
  const afterSignOut =
    <A extends unknown[], T>(read: (...args: A) => Promise<T>) =>
    async (...args: A): Promise<T> => {
      await signOut.afterSignOut();
      try {
        return await read(...args);
      } finally {
        await signOut.afterSignOut();
      }
    };

  /**
   * The work of the daily pass that asks the server (§11), after a pass
   * that ran, on its own (`createRelistAfterPass`): it waits until the tab's
   * stream has caught up (`$status`, which follows the tab's client once it
   * is up; the pass neither starts the tab nor waits for it), holding no
   * lock, and gives up when the storage closes or the tab is closed. Then,
   * in the tab, never while it is inert (§12: it takes no edit, and both
   * write rows): the rebuild of the documents whose rows cannot be read
   * (`rebuildUnreadableDocs`; one that fails is logged and the relist still
   * runs), then the recovered canvases (`relistLostCanvases`).
   */
  const relists = createRelistAfterPass({
    $status,
    signal: AbortSignal.any([stopped.signal, tabStop.signal]),
    relist: async () => {
      const current = tab;
      if (current === null || tabStopped) {
        return 0;
      }
      await rebuildUnreadableDocs({
        db: current.database.db,
        client: current.client,
        locks,
        lockName: (canvasId) => canvasLockName(current.personId, canvasId),
        withMaintenance: current.presence?.withMaintenance,
        isOpenHere: isOpenOrSavingHere,
        mayEdit: tabMayEdit,
      }).catch((error: unknown) => {
        console.warn(
          "flow: the documents whose rows cannot be read were not judged; the next pass tries again",
          error
        );
      });
      return await relistLostCanvases({
        db: current.database.db,
        live: current.live,
        client: current.client,
        now,
        mayEdit: tabMayEdit,
      });
    },
  });

  /**
   * The device's sweeps of the daily pass (§11; the later-parts notes for
   * part H), run first inside it, under `flow:media-gc`, in the tab when it
   * is up and takes edits (they never start it nor wait for it, and write
   * nothing while it is inert): the rows a deleted canvas left
   * (`sweepDeletedCanvases`), then the person's `meta` (`repairSyncMeta`).
   * Neither asks the server.
   */
  const sweeps = [
    async () => {
      const current = tab;
      if (current === null || !tabMayEdit()) {
        return;
      }
      await sweepDeletedCanvases({
        db: current.database.db,
        locks,
        lockName: (canvasId) => canvasLockName(current.personId, canvasId),
        withMaintenance: current.presence?.withMaintenance,
        isOpenHere: isOpenOrSavingHere,
        mayEdit: tabMayEdit,
      });
    },
    async () => {
      const current = tab;
      if (current === null || !tabMayEdit()) {
        return;
      }
      await repairSyncMeta(current.database.db);
    },
  ];

  /**
   * `media.collectGarbage` (§7, §11): the synced kind's pass under 3.1's
   * schedule and lock (`collectMediaGarbage`), with its own last-run key. It
   * runs the device's sweeps first (`sweeps`), keeps what every person
   * database, every overlay, the legacy stores and the upload queue refer
   * to (`readDeviceMediaReferences`), and runs the daily offer pass
   * (`offers.offer()`, which reads the tab only if it is up). Once a pass
   * ran and let go of `flow:media-gc`, the rebuild of unreadable documents
   * and the recovered canvases' relist start on their own (`relists`),
   * which this does not wait for: their requests never hold the lock
   * another tab's forced pass waits for.
   */
  const collectGarbage = async (
    gcOptions?: CollectGarbageOptions
  ): Promise<GarbageResult> => {
    const legacy = options.legacy?.legacy;
    const result = await collectMediaGarbage({
      localStorage,
      locks,
      now,
      options: gcOptions,
      lastRunKey: SYNC_MEDIA_GC_LAST_RUN_KEY,
      pass: ({ mayDelete, grace }) =>
        runSyncedMediaCleanupPass({
          stores: mediaStores,
          localStorage,
          locks,
          now,
          mayDelete,
          grace,
          references: () =>
            readDeviceMediaReferences({
              indexedDB: options.indexedDB ?? indexedDB,
              localStorage,
              stores: mediaStores,
              legacy:
                legacy === undefined ? null : () => legacy.mediaReferences(),
            }),
          offer: () => offers.offer(),
          sweeps,
        }),
    });
    if (result.ran) {
      relists.afterPass();
    }
    return result;
  };

  const account = createSyncedAccount({
    localStorage,
    locks,
    indexedDB: options.indexedDB,
    protectedGeneration: protectionConfig !== undefined,
    media: mediaStores,
    person: personOf,
    deviceId,
    openDatabase: (personId) =>
      tab !== null && !tabStopped && tab.personId === personId
        ? tab.database.db
        : null,
    refusalsRecorded: refusals.recorded,
    editing,
    closeOwnTab,
    collectGarbage,
    signOut,
    askServer,
  });

  return {
    deviceId,
    promptRecovery: createPromptRecoveryStorage(async ({ personId }) => {
      const current = await tabUnlessParked();
      return current?.personId === personId ? current.database.db : null;
    }),
    readShareManifest: untilLetGo(async (canvasId) => {
      const current = await started();
      return await readSharedCanvasManifest(current.database.db, canvasId, {
        awaitingRemoval: current.client.awaitingRemoval,
        listingScope: "canvas",
      });
    }),
    readShareSelection: untilLetGo(
      async (canvasId, cards) =>
        await readSharedCanvasSelection(
          (await started()).database.db,
          canvasId,
          cards
        )
    ),
    readLocalCopyScope: async (personId, signal) => {
      const attempt = new AbortController();
      const lifetime = AbortSignal.any([
        signal,
        attempt.signal,
        stopped.signal,
        tabStop.signal,
      ]);
      try {
        const copy = await startLocalSyncedTab({
          personId,
          indexedDB: options.indexedDB ?? indexedDB,
          localStorage,
          signal: lifetime,
          editing,
          onConnectionLost: () => attempt.abort(),
        });
        return !lifetime.aborted && copy.list.kind === "present"
          ? copy.scope
          : null;
      } catch {
        return null;
      } finally {
        attempt.abort();
      }
    },
    account,
    sync,
    generation: {
      outbox: async () => {
        const current = await started();
        const active = protection.local(current);
        if (active !== null || protectionConfig === undefined) {
          return active ?? current.generationOutbox;
        }
        return {
          ...current.generationOutbox,
          listDiagnostics: async (world: string) => {
            const empty = { commands: [], stages: [] };
            if (!mayReadProtected(current, world)) {
              return empty;
            }
            const connection = await openProtectedGenerationDatabaseToLook({
              indexedDB: options.indexedDB ?? indexedDB,
              localStorage,
              personId: current.personId,
            });
            if (connection === null) {
              return empty;
            }
            try {
              const rows = await readProtectedGenerationDiagnostics(
                connection.db,
                {
                  personId: current.personId,
                  world,
                }
              );
              return mayReadProtected(current, world) ? rows : empty;
            } finally {
              connection.close();
            }
          },
        };
      },
      openProtected: async (scope) => {
        if (
          protectionConfig?.allowOpening !== true ||
          !protectionConfig.authenticateOpen(scope) ||
          scope.signal.aborted ||
          scope.verification.aborted
        ) {
          return null;
        }
        const current = await tabUnlessParked();
        return current === null ? null : await protection.open(current, scope);
      },
      hasRetainedGeneration: async (world) => {
        const personId = await personOf();
        if (!isProtectedOwner(personId)) {
          return true;
        }
        const retained = await hasRetainedGeneration({
          indexedDB: options.indexedDB ?? indexedDB,
          localStorage,
          personId,
          world,
        });
        return retained || !isProtectedOwner(personId);
      },
      readProtectedInput: async ({ world, hash, command }) => {
        const current = await tabUnlessParked();
        if (current === null) {
          return undefined;
        }
        const session = generationSession(current);
        return session === null
          ? undefined
          : await protection
              .sender(current, session)
              ?.outbox.readInput(world, hash, command);
      },
      discardDiagnostic: async (scope, expected, signal) => {
        const current = await tabUnlessParked();
        if (current === null || protectionConfig === undefined) {
          return false;
        }
        const authorized = () => {
          return (
            !signal.aborted &&
            current.personId === scope.personId &&
            mayReadProtected(current, scope.world) &&
            current.client.$status.get().caughtUp
          );
        };
        if (!authorized()) {
          return false;
        }
        const storeId: unknown = await promisifyRequest(
          current.database.db
            .transaction(SYNC_META_STORE)
            .objectStore(SYNC_META_STORE)
            .get(SYNC_META_STORE_ID_KEY)
        );
        if (scope.storeId !== storeId || !authorized()) {
          return false;
        }
        const connection = await openProtectedGenerationDatabaseToLook({
          indexedDB: options.indexedDB ?? indexedDB,
          localStorage,
          personId: current.personId,
        });
        if (connection === null) {
          return false;
        }
        try {
          return await discardProtectedGenerationDiagnostic({
            db: connection.db,
            legacyDb: current.database.db,
            locks,
            scope,
            expected,
            signal,
            authorized,
          });
        } finally {
          connection.close();
        }
      },
      confirmTarget: async ({ canvasId, nodeId, incarnation }, signal) => {
        const current = await tabUnlessParked();
        if (current === null || signal.aborted) {
          return "unavailable";
        }
        const docId = canvasDocId(canvasId);
        const docs = current.database.db
          .transaction(SYNC_DOCS_STORE)
          .objectStore(SYNC_DOCS_STORE);
        const counters: unknown = await promisifyRequest(docs.get(docId));
        if (
          counters !== undefined &&
          (!isDocCounters(counters) || counters.held > 0 || counters.unsent > 0)
        ) {
          return "unavailable";
        }
        const copy = await current.client.serverCopy(docId, signal);
        if (copy === null || signal.aborted) {
          return "unavailable";
        }
        if (copy === "deleted") {
          return "gone";
        }
        const doc = loadDoc("canvas", [copy]);
        try {
          if (
            doc.store.pendingStructs !== null ||
            doc.store.pendingDs !== null
          ) {
            return "unavailable";
          }
          const node = readNodeIncarnation(
            doc.getMap(CANVAS_NODES).get(nodeId)
          );
          if (node === null) {
            return "missing";
          }
          return node.client === incarnation.client &&
            node.clock === incarnation.clock
            ? "current"
            : "gone";
        } finally {
          doc.destroy();
        }
      },
      readLocalMedia: (hash) => getAsset(mediaStores, hash),
      send: async (sendOptions) => {
        const current = await tabUnlessParked();
        return current === null
          ? { nextAttemptAt: null }
          : await sendGeneration(current, sendOptions);
      },
    },
    canvases: {
      list: untilLetGo(async () => {
        const startedTab = await started();
        if ((await startedTab.client.whenListCurrent()) === "unknown") {
          return { kind: "unknown" };
        }
        return {
          kind: "present",
          value: readCanvasList(await listDoc(startedTab)),
        };
      }),
      rebuildList: untilLetGo(async () =>
        readCanvasList(await listDoc(await started()))
      ),
      lastOpened: untilLetGo(
        afterSignOut(
          async () => await readSyncLastOpened((await started()).database.db)
        )
      ),
      setLastOpened: untilLetGo(
        afterSignOut(async (id: string) => {
          await writeSyncLastOpened((await started()).database.db, id);
        })
      ),
      create: (input) => {
        if (signOut.inert()) {
          return Promise.reject(inertRefusal("create"));
        }
        const queued = queueCreate(input);
        creating.add(queued);
        const settled = () => {
          creating.delete(queued);
        };
        queued.then(settled, settled);
        return queued.then(async ({ entry, committed }) => {
          await committed;
          return entry;
        });
      },
      rename: async (id, name) => {
        refuseCanvasMutation("rename");
        const current = await started();
        refuseCanvasMutation("rename");
        await current.live.write(LIST_DOC_ID, (doc) =>
          renameCanvasListEntry(doc, id, name)
        );
      },
      remove: async (id) => {
        refuseCanvasMutation("remove");
        const current = await started();
        const fieldsOf = await classifierOf();
        const outcome = await withUserMaintenance(current, id, async (check) =>
          protectionConfig === undefined
            ? await removeUnderLock(current, fieldsOf, id, check)
            : await generationGuard(current).run<RemoveResult>(
                id,
                undefined,
                () => ({ removed: false, reason: "has-media-jobs" }),
                () => removeUnderLock(current, fieldsOf, id, check)
              )
        );
        return outcome.ran
          ? outcome.value
          : { removed: false, reason: "open-elsewhere" };
      },
      load: untilLetGo(load),
      readForExport: untilLetGo(readForExport),
      lease: (id, fingerprint) => {
        upTab();
        refuseWhileInert("lease");
        return sessions.lease(id, fingerprint);
      },
      whenClosed: whenCanvasClosed,
      sessionStatus: sessions.sessionStatus,
      openElsewhere: untilLetGo(async (id) => {
        return await openElsewhere(await started(), id);
      }),
      saveStatus: sessions.saveStatus,
      adopt: (input) =>
        input.mode === "replace" ? replaceCanvas(input) : adoptNew(input),
      wasMoved: untilLetGo(async (legacyCanvasId) =>
        (await readSyncMoved((await started()).database.db)).includes(
          legacyCanvasId
        )
      ),
      replaceRefusal: untilLetGo(async (canvasId) => {
        const current = await started();
        const refusal =
          (await refusalBeforeClose(current, canvasId)) ??
          (await refusalOfDrain());
        // A sign-out may have made the tab inert during these reads (§12).
        refuseCanvasMutation("replace");
        const status = current.client.$status.get();
        const remote = options.remote.replaceSharedCanvas;
        if (
          refusal === null &&
          status.announcedScope !== undefined &&
          status.world.kind === "ok" &&
          status.announcedScope.world === status.world.name &&
          remote?.refusal !== undefined
        ) {
          return await remote.refusal(
            status.announcedScope,
            canvasId,
            AbortSignal.timeout(15_000)
          );
        }
        return refusal;
      }),
      hasPendingGeneration: async (canvasId, nodeIds) => {
        if (options.generation === undefined || nodeIds.length === 0) {
          return false;
        }
        const current = await started();
        if (protectionConfig !== undefined) {
          return await generationGuard(current).hasPending(canvasId, nodeIds);
        }
        const doc = current.live.get(canvasDocId(canvasId));
        return (
          doc !== null &&
          (await readPendingGenerationTargets(
            current.database.db.transaction(
              generationCommandStores(current.database.db)
            ),
            current.personId,
            canvasId,
            doc,
            nodeIds
          ))
        );
      },
      ...(protectionConfig === undefined
        ? {}
        : {
            guardHistoryStep: async (canvasId, step) =>
              await generationGuard(await started()).history(canvasId, step),
            reserveNodeDeletion: async (canvasId, nodeIds) =>
              await generationGuard(await started()).reserveNodeDeletion(
                canvasId,
                nodeIds
              ),
            reserveRemoteNodeRemoval: async (canvasId, targets, operation) =>
              await generationGuard(await started()).reserveRemoteNodeRemoval(
                canvasId,
                targets,
                operation
              ),
            resumeRemoteNodeRemoval: async (canvasId, storeId) =>
              await generationGuard(await started()).resumeRemoteNodeRemoval(
                canvasId,
                storeId
              ),
          }),
      // A delete's reopen goes as Replace's does: while a sign-out keeps the
      // tab inert, at its end (§12).
      reopen: signOut.reopenCanvas,
    },
    media: { ...media, collectGarbage },
    idle,
    close: () => {
      closed = true;
      stopEditingMode?.();
      stopped.abort();
      copies.close();
      if (tab !== null) {
        stopTab(tab);
      }
    },
  };
}
