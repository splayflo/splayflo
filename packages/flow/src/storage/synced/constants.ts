import type {
  CanvasOverlay,
  SyncMeta,
  SyncPersonEntry,
  SyncStatus,
} from "./types";

/**
 * The device store (sync spec §6). Names and versions only; the row keys'
 * builders and parser are beside this file.
 */

/** A person's database is `<prefix><encodeURIComponent(personId)>`. */
export const SYNC_DB_PREFIX = "splayflo-sync:";
/** Fresh databases use IndexedDB's implicit initial version. */
export const SYNC_DB_VERSION = 1;
/** The highest supported schema, used only by profiles opened by the preview. */
export const SYNC_DB_PREVIEW_VERSION = 2;
/** `[docId, rowKey]` → `{ bytes, acked }`. */
export const SYNC_ROWS_STORE = "rows";
/** `docId` → `{ rowCount, unsent, held }`. */
export const SYNC_DOCS_STORE = "docs";
/** The `docs` index on `unsent`: the documents with unacknowledged `l:` rows. */
export const SYNC_DOCS_UNSENT_INDEX = "unsent";
/** The `docs` index on `held`: the documents with `q:` rows. */
export const SYNC_DOCS_HELD_INDEX = "held";
/** `canvasId` → `{ viewport, nodes }`. */
export const SYNC_OVERLAYS_STORE = "overlays";
/** Key → `world`, `storeId`, `cursor` and the other single values. */
export const SYNC_META_STORE = "meta";
/** `meta`: the world this database holds (§1). */
export const SYNC_META_WORLD_KEY = "world";
/** `meta`: the server database id the cursor belongs to. */
export const SYNC_META_STORE_ID_KEY = "storeId";
/** `meta`: the highest change number the device has caught up to. */
export const SYNC_META_CURSOR_KEY = "cursor";
/** `meta`: the list document has been exchanged at least once. */
export const SYNC_META_LIST_KNOWN_KEY = "listKnown";
/** `meta` key prefix: a listed zero-node canvas whose empty document was confirmed in this scope. */
export const SYNC_META_CONFIRMED_EMPTY_CANVAS_KEY = "confirmedEmptyCanvas";
/** What `meta` answers on a new database: no world, no `storeId`, cursor 0, list not known. */
export const EMPTY_SYNC_META = {
  world: null,
  storeId: null,
  cursor: 0,
  listKnown: false,
} satisfies SyncMeta;
/** `meta`: a counter each adoption raises, never deleted (§11's offer pass records how far it offered: `offeredUpTo`). */
export const SYNC_META_OFFER_DUE_KEY = "offerDue";
/**
 * `meta`: the `offerDue` value the last completed offer pass started with
 * (§11); an offer pass is due while `offerDue` is above it.
 */
export const SYNC_META_OFFERED_UP_TO_KEY = "offeredUpTo";
/** `meta`: the hashes the media route refused for good, never offered again (§6, §11). */
export const SYNC_META_REFUSED_FILES_KEY = "refusedFiles";
/** `meta`: the legacy canvas ids moved into this database (§12). */
export const SYNC_META_MOVED_KEY = "moved";
/** `meta`: the canvas the person last opened on this device (§7, `lastOpened`). */
export const SYNC_META_LAST_OPENED_KEY = "lastOpened";
/**
 * `meta`: the copies owed to the server (versions spec §2, "A canvas deleted
 * elsewhere"): canvas id → the ids of its documents still owed.
 */
export const SYNC_META_COPIES_OWED_KEY = "copiesOwed";
/** `canvasId` → the time this device removed the canvas or learned it was deleted. */
export const SYNC_DELETED_STORE = "deleted";
/** Preview v2: `[world, batchId, commandId?]` → a pending generation command. */
export const SYNC_GENERATION_STORE = "generationCommands";
export const SYNC_GENERATION_WORLD_INDEX = "world";
/** v1 `meta`: `[generationCommand, world, batchId, commandId?]` → a pending command. */
export const SYNC_GENERATION_COMMAND_KEY = "generationCommand";
export const SYNC_GENERATION_MODE_KEY = "generationMode";
export const SYNC_OBSERVED_GENERATION_KEY = "observedGeneration";
export const SYNC_GENERATION_RECEIPT_KEY = "generationReceipt";
export const SYNC_GENERATION_UNCERTAINTY_KEY = "generationUncertainty";
export const GENERATION_COMMAND_DEADLINE_MS = 15_000;
export const GENERATION_COMMAND_MAX_FAILURES = 10;

/** `localStorage`: one entry per person this browser has known. */
export const SYNC_PEOPLE_KEY = "flow:sync-people:v1";
/** Held for every read-change-write of `SYNC_PEOPLE_KEY`. */
export const SYNC_PEOPLE_LOCK = "flow:sync-people";

/** What the registry holds for a person it has nothing about. */
export const EMPTY_SYNC_PERSON = {
  hasDatabase: false,
  notMine: false,
  legacySkipped: [],
  signingOut: null,
  forgetting: false,
} satisfies SyncPersonEntry;

/** A batch of rows is written this long after its first row, or at once on `idle()`. */
export const SYNC_ROW_BATCH_MS = 50;
/** A batch that failed is retried after this, doubled per failure in a row. */
export const SYNC_BATCH_RETRY_MS = 1000;
/** The longest wait between two tries of a failed batch. */
export const SYNC_BATCH_RETRY_MAX_MS = 30_000;
/** A batch holds at most this many rows, not counting a `save`'s overlay. */
export const SYNC_BATCH_MAX_ROWS = 50;

/** The row holding a document's folded state. */
export const FOLDED_ROW_KEY = "f";
/** `l:<time>-<uuid>`: an update made in this browser. */
export const LOCAL_ROW_PREFIX = "l:";
/** `r:<storeId>:<seq>`: an update from the stream. */
export const STREAM_ROW_PREFIX = "r:";
/** `x:<uuid>`: what an exchange brought. */
export const EXCHANGE_ROW_PREFIX = "x:";
/** `q:<uuid>`: an update the server refused. */
export const REFUSED_ROW_PREFIX = "q:";
/**
 * Width of the time in an `l:` key. Base 36 digits sort as text only when
 * every time has the same count of them, and a millisecond clock gains a
 * digit in 2059; nine hold times up to the year 5188.
 */
export const LOCAL_ROW_TIME_DIGITS = 9;

/** A pushed local update is sent this long after the commit that wrote it, so one burst is one request. */
export const SYNC_PUSH_DELAY_MS = 50;
/** A wait for a canvas or the list gives up and answers from the device's copy after this long. */
export const SYNC_OPEN_WAIT_MS = 10_000;
/**
 * `account.pending()` waits this long at most for its push's answers (§7);
 * what is not answered by then counts as not on the server.
 */
export const SYNC_PENDING_PUSH_MS = 10_000;
/** A marked request answered 500 this many times in a row, with the stream open, demotes its documents (versions spec §2, row 19). */
export const SYNC_DEMOTE_AFTER_FAILURES = 3;
/** The note after a reconnect checks its rule this long after each marked answer (versions spec §2, "The note"). */
export const SYNC_NOTE_DELAY_MS = 2000;
/** A request holds at most this many SyncStep1s (a SyncStep1's reply can be a whole document). */
export const SYNC_MAX_STEP1 = 20;
/** A world whose name starts so is a local server's (`local-<storeId>`, §1): only it offers "Use this server". */
export const LOCAL_WORLD_PREFIX = "local-";

/** The tabs of one person talk on `<prefix><personId>` (§7, "Tabs of one browser"). */
export const SYNC_TAB_CHANNEL_PREFIX = "flow:sync:";
/**
 * The editing lock, the Web Lock `<prefix><personId>` (§12): every tab of the
 * person holds it shared and opens their database only under it; a sign-out
 * takes it exclusively.
 */
export const SYNC_EDITING_LOCK_PREFIX = "flow:editing:";
/**
 * The owed copies' lock, the Web Lock `<prefix><personId>` (versions spec
 * §2, "The owed copy"): the push sends owed copies only while it holds it,
 * taken if free, so one tab of the browser sends them at a time.
 */
export const SYNC_OWED_LOCK_PREFIX = "flow:sync-owed:";
/**
 * `beginSignOut` rejects when the editing lock has not come exclusively
 * this long after it asked: another tab is still busy, and the sign-out is
 * canceled (§12, "Sign-out" step 1).
 */
export const SIGN_OUT_LOCK_WAIT_MS = 5000;

/**
 * `localStorage`: the time of this device's last finished cleanup pass of the
 * synced kind (§11), a decimal string. Its own key, so the daily pass of a
 * build from before 3.4 (`flow:media-gc:last-run`) never delays it.
 */
export const SYNC_MEDIA_GC_LAST_RUN_KEY = "flow:media-gc:synced:last-run";
/**
 * The cleanup pass relists a canvas document the list lacks only once its
 * newest `l:` row is older than this (§11, "Recovered canvases"): its list
 * entry has had time to arrive.
 */
export const RELIST_AFTER_MS = 10 * 60_000;

/** A canvas's live document that `load` opened closes this long after it, if no lease takes it (§7). */
export const SYNC_LOAD_KEEP_MS = 30_000;
/**
 * The owner's `save` writes the list entry's `editedAt` and `nodeCount`
 * when the entry's `editedAt` is older than this, or the node count changed
 * by an edit of this tab (§7).
 */
export const LIST_EDITED_WRITE_MS = 5 * 60_000;

/** The overlay `create()` writes for a canvas created empty: it marks the canvas as this device's, so it opens empty, never "waiting" (§7). */
export const EMPTY_CANVAS_OVERLAY = {
  viewport: null,
  nodes: {},
} satisfies CanvasOverlay;
/** A sync client's first status, before its stream opens; the synced kind's `sync.$status` answers it until its tab's client exists. */
export const INITIAL_SYNC_STATUS = {
  world: { kind: "unknown" },
  listKnown: false,
  caughtUp: false,
  catchingUp: false,
  copyOnly: false,
} satisfies SyncStatus;
