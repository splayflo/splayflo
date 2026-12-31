import type {
  DeletedCanvasEntry,
  DeletedVersionsReply,
  ExchangeMessage,
  ExchangeReply,
  ExchangeStatus,
  NodeIncarnation,
  OfflineMark,
  ReconnectVersions,
  RestoreAsNewReply,
  RestoreReply,
  RestoreVersionBody,
  SharedCanvasManifest,
  SharedCanvasWriteOrigin,
  SyncChanges,
  VersionEntry,
  VersionSide,
  VersionsReply,
} from "@splayflo/sync";
import type {
  GenerationAccepted,
  GenerationAck,
  GenerationActionCommand,
  GenerationCapability,
  GenerationPut,
  GenerationRecovery,
  GenerationStop,
  GenerationTarget,
  MODEL3D_CREATION_REVISION,
} from "@splayflo/wire";
import type { ReadableAtom } from "nanostores";
import type * as Y from "yjs";
import type { FlowCanvasSnapshot } from "@/canvases/types";
import type { StructuralHistoryStep } from "@/canvasHistory/types";
import type { MediaStores } from "@/storage/local/media/types";
import type {
  BroadcastChannelLike,
  CanvasListEntry,
  CollectGarbageOptions,
  FlowStorage,
  GarbageResult,
  LeaseDocument,
  LockManagerLike,
  PendingCount,
  RecordQueue,
  StorageTimers,
} from "@/storage/types";
import type {
  CanvasMaintenance,
  CheckCanvasMaintenance,
  createCanvasPresence,
} from "./createCanvasPresence";
import type { createGenerationOutbox } from "./createGenerationOutbox";
import type { ProtectedDiagnosticSelection } from "./discardProtectedGenerationDiagnostic";
import type { PromptRecoveryStorage } from "./promptRecoveryTypes";
import type {
  ProtectedGenerationCommand,
  ProtectedGenerationMigration,
} from "./protectedGenerationTypes";
import type { ExactGenerationTarget } from "./readPendingGenerationTargets";
import type { ProtectVersionRestore } from "./restoreVersionInTab";
import type { NativePromptDraftPair } from "./watchNativePromptDrafts";

// Types only, as the sync spec writes them (§7, §8): `FlowStorage.account`
// and `FlowStorage.sync` name them, and the local kind answers null for
// both. The synced kind implements them.

export type AccountHandle = {
  /**
   * The signed-in person, asking the server: first one push of every
   * document with unsent rows, waiting for its answers (at most
   * SYNC_PENDING_PUSH_MS, 10 s), then an offer pass (§11), which
   * queues every referenced file the server lacks and, when it completes,
   * records the offerDue it started with as offeredUpTo (§6), so an adoption
   * that raised offerDue meanwhile stays due; then `pendingFor` them. `checked` is false when the pass could
   * not ask the server. Answers zeros, checked, at once before the person
   * resolves: the person counts as resolved when `person()` settles within
   * the task `pending()` was called in, so the app's `person()` must be one
   * cached promise. On a page whose stream has not opened yet, the push
   * waits for its first open within the same SYNC_PENDING_PUSH_MS. Before or
   * after the stream's first open, it gives up at once, sending nothing,
   * whenever the client gives up: offline, after two `lost` in a row, on a
   * world mismatch, and while the client is stopped or closed. It counts
   * committed rows only (sign-out runs `idle()` first, §12). A tab parked
   * behind a sign-out (§12) pushes and offers nothing, and answers
   * `checked: false` with this device's counts. In the signing-out tab,
   * `beginSignOut` has closed every canvas first, so no lease is left to
   * write after the count (§12).
   */
  pending: () => Promise<PendingCount & { checked: boolean }>;
  /**
   * Any person with a database here, from this device alone: documents with
   * unacked or q: rows, queue entries (parked included, each file once), open
   * batches this device drives, offerDue, and refused files a document of
   * theirs references and this device holds. Asks no server.
   */
  pendingFor: (personId: string) => Promise<PendingCount>;
  notMine: () => Promise<boolean>;
  setNotMine: () => Promise<void>;
  /** Legacy canvas ids the move skipped for this person (§12). */
  legacySkipped: () => Promise<readonly string[]>;
  addLegacySkipped: (canvasIds: readonly string[]) => Promise<void>;
  /** True while another tab's sign-out holds or waits for the editing lock exclusively: the app shows "Signing out…" (§12). */
  $signingOut: ReadableAtom<boolean>;
  /**
   * Closes every canvas this tab has a session on and waits for their
   * sessions to close (their editors unmount, saving their last edits);
   * then marks signingOut in the registry, tells the other tabs, asks for
   * the Web Lock flow:editing:<personId> exclusively and only then releases
   * this tab's shared hold, and resolves once it holds that lock
   * exclusively (every other tab has closed its canvases, flushed and let
   * go). Either wait rejects after 5 s (§12); the cancel reopens the
   * canvases.
   */
  beginSignOut: () => Promise<void>;
  /** Records that the pending check passed, or that "Sign out anyway" was chosen. */
  clearSignOut: () => Promise<void>;
  cancelSignOut: () => Promise<void>;
  /** Records the exact local data authorized for removal before the auth request. */
  authorizeSignOut?: (
    personId: string,
    options: { onlyIfClean: boolean; detached?: boolean }
  ) => Promise<"authorized" | "kept" | "legacy">;
  /** Confirms the authorization after successful sign-out and cleans the matching data. */
  completeSignOut?: (personId: string) => Promise<"forgotten" | "kept">;
  /**
   * Marks the person's registry entry `forgetting`, deletes their database
   * and queue entries, then empties the entry but for notMine and
   * legacySkipped (hasDatabase false). With onlyIfClean, only when
   * `pendingFor` them is all zeros and offerDue false.
   */
  forget: (
    personId: string,
    options?: { onlyIfClean?: boolean }
  ) => Promise<"forgotten" | "kept">;
  /**
   * Finishes or drops a sign-out, and finishes a `forget`, that a closed tab
   * left half-done (§12), and answers the people it forgot, each once (Muse
   * then removes `muse:person` when it names one of them). The
   * storage runs it itself at page load, with `signedIn()`, before it takes
   * its shared hold or opens any database; exposed for tests.
   */
  recover: (signedIn: string | null) => Promise<string[]>;
};

export type SyncStatus = {
  world:
    | { kind: "unknown" }
    | { kind: "ok"; name: string }
    | { kind: "mismatch"; copy: string; server: string };
  /** The latest stream open's scope, kept through a transient disconnect. */
  announcedScope?: { world: string; storeId: string };
  listKnown: boolean;
  /** The catch-up has finished, and the stream has not been lost since. */
  caughtUp: boolean;
  /** Recovery pulled the server copy while mutations and refills stayed parked. */
  writesParked?: true;
  /** True while this tab holds the catch-up lock and runs catch-up steps 3.1 to 3.3; false while it waits for the lock, during a backoff, and after. */
  catchingUp: boolean;
  /** A wait gave up and answered from the device's copy; false again once caught up, or, while caught up, once no document is kept from being current. */
  copyOnly: boolean;
};

export type SyncHandle = {
  $status: ReadableAtom<SyncStatus>;
  whenCanvasCurrent: (canvasId: string) => Promise<"current" | "copy">;
  whenListCurrent: () => Promise<"current" | "copy" | "unknown">;
  onListChange: (listener: () => void) => () => void;
  /** A request's rows were refused (§8): Muse shows its toast once per page. */
  onChangeRefused: (listener: (docId: string) => void) => () => void;
  onCanvasDeleted: (listener: (canvasId: string) => void) => () => void;
  /** One exchange of canvas:<id> with an empty state vector, discarded: whether the server holds it. */
  probeCanvas: (canvasId: string) => Promise<"absent" | "present" | "deleted">;
  /** Local worlds only: record the server's world and reset (§1). */
  useServerWorld: () => Promise<void>;
  /**
   * The device went online or offline (`FlowStorageProvider` calls it on the
   * window's `online` and `offline` events): the waits are checked again, so
   * one answers `copy` at once when `isOnline()` turned false.
   */
  connectivityChanged: () => void;
  /**
   * The note after a reconnect (versions spec §2, "The note"; §8): the
   * canvases this tab's reconnects saved a version of, not reported before
   * on this page. An answer no listener has taken is kept and given to the
   * first listener. Answers the function that stops listening.
   */
  onVersionsSaved: (listener: (saved: VersionsSaved) => void) => () => void;
  /**
   * The canvas's versions, newest first (versions spec §4, §7). Like the
   * three below, it starts the tab and rejects at once, asking nothing, with
   * `SyncRemoteError("world-mismatch")` under a known world mismatch (online
   * or not: it lasts until the next open), else with `SyncOfflineError` while
   * `isOnline()` is false or before the stream has opened once; a refusal the
   * server answered rejects as its `SyncRemoteError`.
   */
  versions: (canvasId: string) => Promise<VersionEntry[]>;
  /** Each deleted canvas with its listed deletion versions (versions spec §4, §7); refused as `versions` is. */
  deletedVersions: () => Promise<DeletedCanvasEntry[]>;
  /**
   * Restores one side of a version onto its live canvas (versions spec §5,
   * §7), refused as `versions` is: in one rows transaction it brings the
   * canvas's live copy up to its rows and reads the canvas document's state
   * vector from them, sends it with this device's label, and stores the
   * answer's `canvasUpdate` as an acknowledged `x:` row. It resolves once that
   * row committed and was applied to the live copy, so the canvas history
   * has reset its stacks by then, even while the stream is down; it rejects
   * at once when the write queue reports a failing batch or closes, and with
   * `SyncRemoteError("conflict")` of code `deleted` when the canvas is in the
   * `deleted` store once the row committed. A restore of histories alone
   * (no `canvasUpdate`) resolves on the answer.
   */
  restoreVersion: (
    request: RestoreVersionRequest
  ) => Promise<{ restoredAt: number | null }>;
  /**
   * Restores a deleted canvas as a new one (versions spec §5, §7), refused as
   * `versions` is: it resolves only once this tab's list names the new canvas
   * (read after the answer, after an `exchangeList()` when missing, and at
   * every `onListChange`), and rejects with `RestoredNotListedError`
   * `SYNC_OPEN_WAIT_MS` after the answer when the list never does.
   */
  restoreAsNew: (request: {
    canvasId: string;
  }) => Promise<{ canvasId: string; name: string }>;
  /**
   * The push of a canvas's changes before a restore (versions spec §7, row
   * 16), on the push's `now()`: true once no document of the canvas the push
   * may send (no `q:` row, not awaiting the removal handler) holds an
   * unacknowledged `l:` row, false at the deadline, on the storage's timers.
   * A history the push holds back for the listing counts as unsent. Never
   * rejects for being offline: it answers by the rows.
   * Sharing can also wait for sendable edits to this canvas's list entry.
   */
  sendCanvas: (
    canvasId: string,
    deadlineMs: number,
    options?: { includeListing?: boolean }
  ) => Promise<boolean>;
};

/** Which version and which of its sides a restore asks for (versions spec §4). */
export type RestoreVersionRequest = {
  canvasId: string;
  versionId: string;
  side: VersionSide;
  audienceRevision?: number;
};

/** What a version request is sent with: the tab's remote, the world it goes under, and the client's lifetime signal. */
export type VersionRequestDeps = {
  remote: SyncRemote;
  world: string;
  signal: AbortSignal;
};

/** What `restoreVersionInTab` works with (versions spec §7, `restoreVersion`). */
export type RestoreVersionDeps = VersionRequestDeps & {
  db: IDBDatabase;
  /** The answer's `x:` row is queued with `enqueueRows`; `idle()` tells it the queue is failing. */
  queue: Pick<RowQueue, "enqueueRows" | "idle">;
  live: LiveDocs;
  /** The tab's offline mark: its `device` is the label the restore is sent with. */
  mark: () => OfflineMark;
};

/** What `restoreAsNewInTab` works with (versions spec §7, `restoreAsNew`). */
export type RestoreAsNewDeps = VersionRequestDeps & {
  /** The wait for the list after the answer runs on these. */
  timers: StorageTimers;
  /** Called when the list changed from elsewhere; answers its unsubscribe. */
  onListChange: (listener: () => void) => () => void;
  /** The list as this tab holds it now. */
  rebuildList: () => Promise<readonly CanvasListEntry[]>;
  /** A fresh exchange of the list: true once its answer is stored. Never rejects. */
  exchangeList: () => Promise<boolean>;
};

/** What `sendCanvasChanges` works with (versions spec §7, `sendCanvas`). */
export type SendCanvasDeps = {
  db: IDBDatabase;
  /** The deadline and the waits between pushes run on these. */
  timers: StorageTimers;
  /** The push's `now()`, bounded: resolves once that push ended. Never rejects. */
  pushNow: (shareCanvasId?: string) => Promise<void>;
  /** A history waiting for the removal handler: the push does not send it. */
  awaitingRemoval: (docId: string) => boolean;
};

/**
 * What the note after a reconnect reports (versions spec §2, "The note"):
 * the live canvases a reconnect saved a version of, and the canvases deleted
 * elsewhere whose copy it kept.
 */
export type VersionsSaved = { canvases: string[]; deleted: string[] };

/** `onVersionsSaved`'s listeners (`createVersionsSavedListeners`): an answer no listener took is kept for the first. */
export type VersionsSavedListeners = {
  emit: (saved: VersionsSaved) => void;
  subscribe: (listener: (saved: VersionsSaved) => void) => () => void;
};

/**
 * The note after a reconnect (versions spec §2, "The note"), one per tab:
 * it asks the server which canvases its marked requests saved a version
 * of, when "sent out" holds, no owed send of this open is in flight, and a
 * marked request was answered since its last ask.
 */
export type VersionNotes = {
  /** A marked request carrying `reconnectId` was answered 200: the rule is checked `SYNC_NOTE_DELAY_MS` later. */
  markedAnswered: (reconnectId: string) => void;
  /**
   * Counts one owed send in flight and answers its release, which counts it
   * done once and, when no marked answer's wait is pending, checks the rule
   * again; a release of a send started before the latest `opened()` is
   * ignored.
   */
  owedSending: () => () => void;
  /** An `open` matched: the owed sends in flight are counted over from none. */
  opened: () => void;
  /** "Sent out" holds now: when it did not, the rule is checked at once. */
  sentOut: () => void;
  /** "Sent out" no longer holds (every `lost`, and `caughtUp` turning false). */
  notSentOut: () => void;
  /** Cancels every timer; no ask is made or reported afterwards. */
  close: () => void;
};

/** What `hasOfflineChangedDocs` reads with: the tab's database, clock, offline state and the removal handler's waiting histories. */
export type OfflineChangedDocsDeps = {
  db: IDBDatabase;
  now: () => number;
  offline: Pick<OfflineState, "isDemoted">;
  awaitingRemoval: (docId: string) => boolean;
};

/**
 * The server, as the app reaches it for the sync client (sync spec §8). A
 * request's rejection is a `SyncRemoteError`. The remote passes its `signal`
 * to the request for both `changes` and `exchange`, so an abort settles it
 * at once: the client's request queue keeps its one-at-a-time slot until the
 * remote settles.
 */
export type SyncRemote = {
  changes: (
    since: number,
    storeId: string | null,
    signal: AbortSignal
  ) => Promise<SyncChangesAnswer>;
  /**
   * `offline` marks the request as a reconnect's (versions spec §2): the
   * remote sends `X-Splayflo-Offline: 1` with the id and the device label, and
   * the server saves a version of the changes it carries.
   */
  exchange: (
    world: string,
    body: Uint8Array,
    signal: AbortSignal,
    offline?: OfflineMark,
    sharedOrigins?: string
  ) => Promise<Uint8Array>;
  replaceSharedCanvas?: {
    refusal?: (
      scope: { world: string; storeId: string },
      canvasId: string,
      signal: AbortSignal
    ) => Promise<"shared" | null>;
    available: (
      scope: { world: string; storeId: string },
      signal: AbortSignal,
      recovery: boolean
    ) => Promise<boolean>;
    preflight: (
      canvasId: string,
      rows: ReadonlyArray<ExchangeMessage>
    ) => "invalid_rows" | "size_limit" | null;
    cancel: (
      scope: { world: string; storeId: string },
      canvasId: string,
      replacementId: string,
      signal: AbortSignal
    ) => Promise<"committed" | "cancelled">;
    commit: (
      input: {
        world: string;
        storeId: string;
        canvasId: string;
        replacementId: string;
        baseManifest: SharedCanvasManifest;
        recoveryManifest?: SharedCanvasManifest;
        rows: ReadonlyArray<ExchangeMessage>;
      },
      signal: AbortSignal
    ) => Promise<
      | "committed"
      | "canvas_shared"
      | "replacement_pending"
      | "baseline_mismatch"
      | "stale_replacement"
      | "generation-active"
      | "invalid_rows"
      | "size_limit"
      | "request_reused"
      | "incomplete_replacement"
    >;
  };
  /** The canvas's `reconnect` and `restore` versions, newest first (versions spec §4). */
  versions: (
    world: string,
    body: { canvasId: string },
    signal: AbortSignal
  ) => Promise<VersionsReply>;
  /** Each deleted canvas with its listed deletion versions (versions spec §4). */
  deletedVersions: (
    world: string,
    body: Record<string, never>,
    signal: AbortSignal
  ) => Promise<DeletedVersionsReply>;
  /** The canvases the given reconnects saved versions of (versions spec §4). */
  reconnectVersions: (
    world: string,
    body: { reconnectIds: readonly string[] },
    signal: AbortSignal
  ) => Promise<ReconnectVersions>;
  /** Restores one side of a version onto its live canvas (versions spec §4). */
  restoreVersion: (
    world: string,
    body: RestoreVersionBody,
    signal: AbortSignal
  ) => Promise<RestoreReply>;
  /** Restores a deleted canvas as a new one (versions spec §4). */
  restoreAsNew: (
    world: string,
    body: { canvasId: string },
    signal: AbortSignal
  ) => Promise<RestoreAsNewReply>;
  /** The stream's events, in order; returns what stops listening. Opens the stream on first use. */
  listen: (listener: (event: SyncStreamEvent) => void) => () => void;
};

export type SyncChangesAnswer = SyncChanges & { world: string };

/**
 * `lost` is the stream ending, failing or going silent (2.5's rules); the
 * remote reconnects with 2.5's backoff and sends `open` again. The remote
 * sends `lost` for every failed reconnect attempt, not once per drop: the
 * client's waits answer `copy` after two `lost` in a row without an `open`.
 */
export type SyncStreamEvent =
  | { type: "open"; world: string; storeId: string }
  | { type: "update"; docId: string; seq: number; update: Uint8Array }
  | { type: "changed"; docId: string; seq: number }
  | { type: "deleted"; docId: string; seq: number }
  | { type: "removed"; docId: string; seq: number }
  | { type: "lost" };

/**
 * `signed-out`: a 401. `world-mismatch`: a 409. `invalid`: a 400.
 * `not-found`: a 404. `conflict`: a 409 whose `code` is not
 * `world_mismatch`. `failed`: anything else.
 */
export type SyncRemoteErrorKind =
  | "signed-out"
  | "world-mismatch"
  | "invalid"
  | "not-found"
  | "conflict"
  | "failed";

/**
 * What `meta` holds of the sync client's state (sync spec §6): the world and
 * `storeId` recorded, the cursor, and whether the list has been exchanged.
 */
export type SyncMeta = {
  world: string | null;
  storeId: string | null;
  /** The highest change number the device has caught up to; 0 before any. */
  cursor: number;
  listKnown: boolean;
};

/** What `parseRowKey` reads out of a row key (sync spec §6, "Row keys"). */
export type ParsedRowKey =
  | { kind: "f" | "l" | "x" | "q" }
  | { kind: "r"; storeId: string; seq: number };

/**
 * What this browser remembers about one person, in `localStorage`
 * `flow:sync-people:v1` (sync spec §6, "Registry and device id"). The entry
 * outlives the person's database.
 */
export type SyncPersonEntry = {
  /** Whether `splayflo-sync:<id>` exists here. */
  hasDatabase: boolean;
  /** The answer to "This browser was last used by someone else" (row 14). */
  notMine: boolean;
  /** Legacy canvas ids the move skipped for this person (§12). */
  legacySkipped: readonly string[];
  /** A sign-out is under way; `cleared` once its pending check passed or "Sign out anyway" was chosen (§12). */
  signingOut: { cleared: boolean } | null;
  /** Set by `forget` before it deletes anything, so `recover` can finish it. */
  forgetting: boolean;
};

/**
 * One connection to a person's database (sync spec §6). `close()` closes it
 * without calling the opener's `onVersionChange`.
 */
export type PersonDatabase = {
  db: IDBDatabase;
  close: () => void;
};

export type OpenPersonDatabaseOptions = {
  indexedDB: IDBFactory;
  localStorage: Storage;
  locks: LockManagerLike | null;
  personId: string;
  /** Called once when the connection is lost: `versionchange`, or the browser's own `close` (the synced kind reloads). */
  onVersionChange: () => void;
};

export type OpenPersonDatabaseToLookOptions = {
  indexedDB: IDBFactory;
  localStorage: Storage;
  personId: string;
};

/** What the `rows` store holds under `[docId, rowKey]` (sync spec §6). */
export type StoredRow = {
  bytes: Uint8Array;
  /** `l:` rows: whether the server answered that it stored the update. */
  acked: boolean;
  /**
   * An unacked `l:` row a fold made out of older ones: the time its oldest
   * part was made, which its own key (the fold's time) no longer says
   * (versions spec §2). Absent on every other row.
   */
  since?: number;
  sharedOrigin?: SharedCanvasWriteOrigin;
};

/** A row to write: its document, its key and what it holds. */
export type DeviceRow = StoredRow & {
  docId: string;
  rowKey: string;
  /** Private local proof consumed in the row transaction. */
  promptDrafts?: NativePromptDraftPair[];
};

/**
 * What the `docs` store holds under `docId`: the rows of the document,
 * its unacknowledged `l:` rows and its `q:` rows.
 */
export type DocCounters = {
  rowCount: number;
  unsent: number;
  held: number;
  /** The owed copy was answered. Rows are kept locally until guarded deletion. */
  owedAcknowledged?: true;
};

/** What a transaction adds to each document's counters, by `docId`. */
export type CounterChanges = Map<string, DocCounters>;

/**
 * What the `overlays` store holds under `canvasId` (sync spec §6): this
 * device's own view of a canvas, never synced: the viewport and each node's
 * `localDataKeys` values.
 */
export type CanvasOverlay = {
  viewport: FlowCanvasSnapshot["viewport"];
  nodes: Record<string, Record<string, unknown>>;
};

export type CanvasCopiesOptions = {
  timers: StorageTimers;
  /** Closes the canvas's live copy, if it is still `doc`, and its histories' copies unless a canvas copy is still open (`closeCanvasCopy`). */
  close: (canvasId: string, doc: Y.Doc | null) => void;
};

/** The canvas copies a tab keeps open (`createCanvasCopies`). */
export type CanvasCopies = {
  /** `load` opened (or took) this copy, built `document.loaded` from it and answered `fingerprint`: kept `SYNC_LOAD_KEEP_MS` from now unless a lease takes it, and that load's `document` kept by `fingerprint` while the copy is. */
  loaded: (
    canvasId: string,
    fingerprint: string,
    document: LeaseDocument
  ) => void;
  /** A new lease takes the copy `load` left, which then waits for its session, with the `loaded` of the load that answered `fingerprint` (the route's), or the newest load's for a fingerprint not of a load's form (an absent canvas's `ABSENT_FINGERPRINT`); null when there is none, it was destroyed, or `fingerprint` is a load's (`SYNCED_FINGERPRINT:<n>`) no load of the copy answered (that load's copy has closed, and the one kept is another load's). */
  take: (canvasId: string, fingerprint: string) => LeaseDocument | null;
  /** The session that took `document` (null: none) has closed: the copy closes. */
  closed: (canvasId: string, document: LeaseDocument | null) => void;
  isOpen: (canvasId: string) => boolean;
  /** Resolves once no copy of the canvas is kept. */
  whenClosed: (canvasId: string) => Promise<void>;
  /** Stops every wait (the tab closes its copies itself). */
  close: () => void;
};

/** What this device holds of a canvas: whether its document has rows (committed or queued), and its overlay. */
export type HeldCanvas = { rows: boolean; overlay: CanvasOverlay | null };

/**
 * A canvas's entry in the list document (sync spec §2, the `list` row): the
 * map under `id` in `canvases`, holding the other four fields. `list()`
 * answers each as a `CanvasListEntry` whose `updatedAt` is `createdAt` (§7).
 */
export type CanvasListDocEntry = {
  id: string;
  name: string;
  createdAt: number;
  editedAt: number;
  nodeCount: number;
};

/** What one batch of the write queue writes in its one transaction. */
export type RowBatchContent = {
  rows: readonly DeviceRow[];
  /** By canvas id: a `save`'s overlay, or an adoption's. */
  overlays: ReadonlyMap<string, CanvasOverlay>;
  /** An adoption's batch raises `offerDue` and records `movedFrom` in `moved`; null for every other batch. */
  adoption: { movedFrom: string | null } | null;
};

/** What a batch's transaction wrote, as `writeRowBatch` answers it. */
export type WrittenRowBatch = {
  /**
   * Every row the batch handed to the transaction, less those of a deleted
   * canvas, whether or not it changed anything: an `r:` row another tab had
   * already stored (add-if-absent skips it) and a re-put identical to the
   * stored row are listed too. Callers filter by row kind and do not read it
   * as "the rows that changed".
   */
  written: DeviceRow[];
  /** The batch's canvases found in the `deleted` store: nothing of theirs was written. */
  deletedCanvases: ReadonlySet<string>;
  /** The documents written whose foldable rows (`rowCount` less `held`) reached `SYNC_FOLD_ROWS`. */
  foldDue: string[];
};

/** What `enqueueAdoption` takes (sync spec §7, "Adopting a canvas", step 2). */
export type AdoptionRows = {
  rows: readonly DeviceRow[];
  overlay?: { canvasId: string; overlay: CanvasOverlay };
  /** A move only: the legacy canvas id, added to `meta.moved`. */
  movedFrom?: string;
  /** Runs synchronously after the batch's writes succeed, before the transaction commits. */
  beforeCommit?: () => void;
  /** Checks the committed canvas and maintenance reservation before writing. */
  checkBeforeWrite?: CheckCanvasMaintenance;
};

/** A batch that committed, as `onCommitted` hears of it. */
export type CommittedRows = {
  /** Every row the batch wrote, including an `r:` row another tab had already stored and an identical re-put: filter by row kind. */
  rows: readonly DeviceRow[];
  adoption: boolean;
};

export type RowQueueOptions = {
  db: IDBDatabase;
  timers: StorageTimers;
  /** The clock a fold's new `l:` row is keyed with. */
  now: () => number;
  /**
   * Called once per batch that committed with rows written, in commit order;
   * the synced kind relays and pushes from it. It must not throw: the queue's
   * state is settled before it is called, so a throw is caught, logged with
   * `console.warn` naming the batch's documents, and the queue goes on, but
   * that batch is then not relayed or pushed by the caller. `rows` lists every
   * row the batch wrote, including an `r:` row another tab had already stored
   * and an identical re-put, so callers filter by row kind.
   */
  onCommitted: (batch: CommittedRows) => void;
  /**
   * Called once per batch that committed holding overlays, in commit order,
   * after `onCommitted`, with the canvases whose newest queued overlay it
   * held: a canvas whose later overlay waits in a batch behind it is left
   * out (that batch reports it). A canvas the batch found deleted is
   * included, though nothing of it was written. A failed batch reports
   * nothing until its retry commits. The synced kind ends a failed save
   * there (sync spec §7, "the save succeeding late"). Must not throw.
   */
  onOverlaysCommitted?: (canvasIds: readonly string[]) => void;
};

/**
 * One tab's ordered write queue (sync spec §6, "Writing rows"). Its
 * `onCommitted` must not throw: a throw is caught and logged, the queue goes
 * on, and the caller loses that batch's relay and push.
 */
export type RowQueue = {
  /**
   * Resolves once the batch holding the last of these rows commits: not while
   * it waits on its timer, is being written, or fails and is retried (a
   * failure that is retried never rejects it). Rejects, with an error saying
   * the queue is closed, only when `close()` drops its batch, or when the
   * batch being written as `close()` ran then fails. A row whose key or
   * document id does not parse throws at once, naming it, and nothing of the
   * call is queued: it would fail its batch, which stays at the head, for
   * good. The rows of one call that fit in one batch (at most
   * `SYNC_BATCH_MAX_ROWS`) go into one batch, the next one when the open
   * batch cannot take them all; a longer call fills batches in order.
   */
  enqueueRows: (
    rows: readonly DeviceRow[],
    checkMaintenance?: CheckCanvasMaintenance
  ) => Promise<void>;
  /**
   * Joins the batch holding the canvas's rows queued before it; resolves when
   * that batch commits. Rejects at once while a batch is failing, when its
   * batch fails (the overlay stays queued and is retried with it), and with
   * `CanvasDeletedError` when the canvas is in the `deleted` store.
   */
  enqueueOverlay: (canvasId: string, overlay: CanvasOverlay) => Promise<void>;
  /** One batch of its own, any size; a failed one leaves the queue and rejects. Bad rows throw at once, as `enqueueRows`'s do. */
  enqueueAdoption: (adoption: AdoptionRows) => Promise<void>;
  /**
   * A document's rows still queued or being written, in queue order; an
   * adoption's are left out. A row is in it from the `enqueueRows` call until
   * its batch's transaction has committed: it leaves in the microtask after
   * that transaction's `complete`, as its waiters resolve. So the live copy
   * calls it in the same task as its load transaction's reads answered,
   * before anything that waits on a timer or an event: a batch that commits
   * in between is then in neither the rows read nor this answer. (IndexedDB
   * runs a load opened after a batch's transaction once that batch commits,
   * and a batch opened after the load once the load is done, so that task
   * misses no row.)
   */
  queuedRowsFor: (docId: string) => DeviceRow[];
  /**
   * Settles as `work` does, unless a batch is failing now or fails before
   * `work` settles: then it rejects at once with that batch's error (sync
   * spec §6: while a batch fails, `save` rejects and `idle()` answers
   * `{ failed: true }`, though the rows it holds wait through its retries). A
   * failed adoption, which leaves the queue, and a batch failing after
   * `close()` are no such failure. `work` itself is left to settle, and its
   * rejection is always observed, so it is never unhandled.
   */
  untilFailure: <T>(work: Promise<T>) => Promise<T>;
  /**
   * Starts every queued batch at once and answers once they committed.
   * By default a failed attempt answers `{ failed: true }`; teardown can wait
   * through retries. A batch lost when the queue closes always counts as failed.
   */
  idle: (options?: {
    throughRetries?: boolean;
  }) => Promise<{ failed: boolean }>;
  /**
   * Drops every batch not being written and rejects its waiters as closed;
   * the batch being written settles as it ends (committed, its waiters
   * resolve; failed, they reject as closed and it is not retried). The queue
   * opens no transaction afterwards.
   */
  close: () => void;
};

/** A request queue's order: a loader's wait goes ahead of every normal request that has not started. */
export type SyncRequestPriority = "loader" | "normal";

/**
 * A message to send, with its mark: `offline` is true for an offline-changed
 * document's whole copy, which goes in requests of its own and carries the
 * tab's reconnect id (versions spec §2).
 */
export type SendMessage = ExchangeMessage & { offline?: boolean };

/**
 * What the queue reports once a request that left has settled: the documents
 * it carried, whether it was marked and the reconnect id it carried (null
 * when unmarked), whether its send was for owed copies, and its `status`:
 * 200 when its reply was read and checked, else the rejection's HTTP status,
 * null for any other error (a network failure, an abort, a malformed reply).
 */
export type RequestReport = {
  docIds: string[];
  offline: boolean;
  reconnectId: string | null;
  status: number | null;
  owed: boolean;
};

/**
 * The tab's offline state (versions spec §2, "The reconnect id" and
 * "Failure"): the reconnect id every marked request carries, the failure
 * counts, and the demoted documents both senders send unmarked.
 */
export type OfflineState = {
  /** The mark a marked request leaves with: the current reconnect id and the device's label, normalized. */
  mark: () => OfflineMark;
  /** "Sent out" held: the next `lost` mints a new reconnect id. */
  noteSentOut: () => void;
  /** The stream was lost: mints a new id when sent out held since the last mint, and clears the flag. */
  lost: () => void;
  /** An `open` matched: every failure count starts over. */
  opened: () => void;
  /**
   * A request settled (the queue's `onSettled`), read only when marked and
   * not owed: 400 or 413 demotes each of its documents, 500 while
   * `streamUp` counts one for each and the third in a row demotes, 200
   * starts each count over, anything else changes nothing.
   */
  settled: (report: RequestReport, streamUp: boolean) => void;
  isDemoted: (docId: string) => boolean;
  /** Demotes a document (the size check's): it is sent unmarked. Logs once per demotion. */
  demote: (docId: string, reason: string) => void;
  /** An owed canvas's documents are never demoted: ends their demotions and counts. */
  undemote: (docIds: Iterable<string>) => void;
  /** These documents' rows are all acknowledged: each demotion ends. */
  acked: (docIds: readonly string[]) => void;
};

/**
 * The tab's exchange requests, one at a time (sync spec §8, "Request limits").
 * `send` splits the messages into requests within the limits, a request never
 * mixing marked and unmarked messages, and answers their replies in message
 * order; it rejects with the first failing request's error, or with the
 * signal's reason, and the rest of that send is never sent. `owed` marks a
 * send of a deleted canvas's owed copies, carried on each request's report.
 */
export type SyncRequestQueue = {
  send: (
    messages: readonly SendMessage[],
    options: { priority: SyncRequestPriority; owed?: boolean },
    signal?: AbortSignal
  ) => Promise<ExchangeReply[]>;
};

/** The tab's live documents, by document id (part D's): the client applies remote updates to them under `REMOTE_ORIGIN`. */
export type LiveDocs = {
  get: (docId: string) => Y.Doc | null;
};

/** What the client hands `applyExchangeRows`: the tab's live documents and its relay to the other tabs. */
export type CommittedRowsDeps = {
  live: LiveDocs;
  /** Relays an update this tab wrote as a row to the other tabs; the bytes are the row's own, never a view into a larger buffer. */
  relay: (docId: string, update: Uint8Array) => void;
};

/** How one document's exchange ended (sync spec §8, "The exchange of one document"). */
export type DocExchangeOutcome =
  /** Its answer is stored, and the server's SyncStep1 was answered `ok` (or there was nothing to send it). */
  | "ok"
  /**
   * Its answer is stored, and the server's SyncStep1 was not answered: a held
   * document (`q:` rows, §6), a history whose node its canvas lacks, or the
   * list held back behind a canvas with unsent rows.
   */
  | "pulled"
  /** The server answered `deleted`; the deletion handler has run. */
  | "deleted"
  /** The server refused the Update; the `l:` rows it carried are `q:` rows now. */
  | "refused";

/** What `exchangeDocs` works with: the tab's database, write queue, requests and live documents, and the client's hooks. */
export type ExchangeDocsDeps = {
  db: IDBDatabase;
  /** An exchange's rows are queued with `enqueueRows`; `idle()` tells it the queue is failing. */
  queue: Pick<RowQueue, "enqueueRows" | "idle">;
  requests: SyncRequestQueue;
  live: LiveDocs;
  /**
   * The ids this tab exchanged since the stream last opened (every `open`
   * replaces the set): a canvas's history ids in it are not exchanged again,
   * and every document whose answer is stored is added to the set the
   * exchange began with, so an answer stored after a newer `open` adds
   * nothing to that open's.
   */
  exchanged: Set<string>;
  /** The deletion handler (§8), for a document answered `deleted`; awaited before the exchange answers. */
  onDeleted: (docId: string) => Promise<void>;
  /** A request's rows were refused: the client calls its `onChangeRefused` listeners. Must not throw. */
  onRefused: (docId: string) => void;
  /**
   * The documents answered `ok` whose rows are all acknowledged once the
   * replies are stored (`unsent` 0), after the transaction commits; not
   * called when there are none. The client's is `offline.acked`, which ends
   * their demotions (versions spec §2). Must not throw.
   */
  onAllAcked?: (docIds: string[]) => void;
  /**
   * A request's replies are stored (`storeUpdateReplies`: its acks and
   * re-keys committed, its refusals reported, its deletions handled). The
   * client's checks whether "sent out" holds (versions spec §2). Must not
   * throw.
   */
  onRepliesStored?: () => void;
  /** The clock a loaded document's waiting time is judged by (versions spec §2). */
  now: () => number;
  /** The tab's offline state: the demoted set the exchange reads, and demotes into. */
  offline: OfflineState;
  /**
   * The largest request body a marked whole state may travel in
   * (`isWithinRequestBody`); `MAX_REQUEST_BODY_BYTES`, the gate's, when
   * absent.
   */
  maxBodyBytes?: number;
};

export type ExchangeDocsOptions = {
  priority: SyncRequestPriority;
  signal?: AbortSignal;
  /** Catch-up must know whether it may advance the durable refill cursor. */
  mode?: "pull-only" | "require-write";
  /** History ids a canvas's histories step never exchanges: the catch-up's histories listed `removed`, which go to the removal handler. */
  excluded?: ReadonlySet<string>;
};

/** One Update's reply, to settle (sync spec §8): its document, the `l:` rows the Update carried, and what the server answered. */
export type UpdateReply = {
  docId: string;
  rowKeys: readonly string[];
  status: ExchangeStatus;
};

/** What `storeUpdateReplies` works with: the database and the client's hooks, as the exchange has them. */
export type UpdateRepliesDeps = Pick<
  ExchangeDocsDeps,
  "db" | "onDeleted" | "onRefused" | "onAllAcked" | "onRepliesStored"
>;

/** What the owed copies are sent with (versions spec §2, "The owed copy"): the push's. */
export type OwedCopyDeps = {
  db: IDBDatabase;
  requests: SyncRequestQueue;
  /** Acknowledge each document now and leave its rows to guarded maintenance. */
  deferOwedCleanup?: boolean;
  /**
   * The largest request body one marked whole state may travel in, an owed
   * document's or the push's (`isWithinRequestBody`);
   * `MAX_REQUEST_BODY_BYTES`, the gate's, when absent.
   */
  maxBodyBytes?: number;
  /**
   * The deletion handler's `dropOwed`: called, not awaited, once a canvas's
   * last owed document is cleared.
   */
  dropOwed: (canvasId: string) => void;
  /**
   * Counts one owed send in flight (the note's, versions spec §2) and
   * answers its release, which the sender calls exactly once when that send
   * has settled, failed or answered with its answer stored (the clear of the
   * documents it answered committed). Must not throw.
   */
  owedSending: () => () => void;
};

/** What the push works with (sync spec §8, "The push."). */
export type SyncPushDeps = UpdateRepliesDeps &
  OwedCopyDeps & {
    timers: StorageTimers;
    /** The owed copies' lock (`SYNC_OWED_LOCK_PREFIX` + `personId`) is asked here; null without Web Locks. */
    locks: LockManagerLike | null;
    /** The person whose owed copies' lock the push takes. */
    personId: string;
    /** The clock a document's waiting time is judged by (versions spec §2). */
    now: () => number;
    /** The tab's offline state: the demoted set the push reads, and demotes into. */
    offline: OfflineState;
    /**
     * Whether the catch-up since page load, or since the last `open` or
     * `lost`, has read its listing (catch-up step 3.1); until then no history
     * document is pushed (an owed copy's are, versions spec §2).
     */
    listingRead: () => boolean;
    /** A history waiting for the removal handler: not pushed while it waits. */
    awaitingRemoval: (docId: string) => boolean;
    /**
     * A push failed (a request's rejection, or the rows could not be read); it
     * is sent again after 2.5's backoff unless the push is closed meanwhile.
     * Called after the retry is scheduled, so it may call `close()`. Must not
     * throw.
     */
    onFailed: (error: unknown) => void;
  };

/** One tab's push (sync spec §8, "The push."): one at a time. */
export type SyncPush = {
  /**
   * A push `SYNC_PUSH_DELAY_MS` from now, after a batch with `l:` rows commits
   * or a catch-up ends. A push already due (or a retry waiting out its backoff)
   * stays as it is; while one runs, another follows it.
   */
  schedule: () => void;
  /**
   * A copy turned owed, or is owed at an open: counts it in flight for the
   * note (`owedSending()`) at once and does what `schedule()` does; the next
   * push to start releases that count when it ends, answered or failed.
   */
  scheduleOwed: () => void;
  /**
   * A push that reads after this call, started at once (`account.pending()`,
   * sync spec §7): with none running, the push due or the backoff's retry is
   * canceled and one starts now; while one runs, the next starts as soon as
   * it ends. Resolves once that push ended, answered or failed (a failed one
   * is retried after the backoff, as any); at once after `close()`, which
   * also resolves a call still waiting. Never rejects.
   */
  now: (shareCanvasId?: string) => Promise<void>;
  /** Cancels the push due and aborts the one in flight; nothing runs afterwards. */
  close: () => void;
};

/** What `applyStreamRows` needs: the tab's live documents. Stream rows are never relayed (every tab receives them). */
export type StreamRowsDeps = { live: LiveDocs };

/** The tab's canvas sessions (part D's), as the deletion handler asks them. */
export type CanvasSessionsLike = {
  /** Whether the canvas is open in this tab. */
  isOpen: (canvasId: string) => boolean;
  /** Resolves once the canvas's session in this tab has closed. */
  whenClosed: (canvasId: string) => Promise<void>;
  /** A canvas-scoped physical drop or repair defers when presence is unsafe. */
  withMaintenance?: CanvasMaintenance;
};

/** What the deletion handler works with (sync spec §8, "The deletion handler"). */
export type DeletionHandlerDeps = {
  db: IDBDatabase;
  /** The time written into the `deleted` store. */
  now: () => number;
  sessions: CanvasSessionsLike;
  /** Canvases this tab removed itself (§7 `remove`): their deletion fires nothing. */
  removedHere: (canvasId: string) => boolean;
  /** Fires the client's `onCanvasDeleted` listeners. Must not throw. */
  canvasDeleted: (canvasId: string) => void;
  /**
   * A canvas deleted elsewhere is owed (versions spec §2): it became owed,
   * `docIds` being every document of it this device holds, now in
   * `copiesOwed`; or a later delivery found it owed already, `docIds` being
   * those still owed. The client undemotes them and schedules the push.
   * Must not throw.
   */
  onOwed: (canvasId: string, docIds: readonly string[]) => void;
  /** The timers a drop that failed after its session closed is retried on. */
  timers: StorageTimers;
};

/** The deletion handler (sync spec §8): `handle` is the exchange's and the push's `onDeleted`. */
export type DeletionHandler = {
  handle: (docId: string) => Promise<void>;
  /**
   * Drops an owed canvas's copy (its rows, `docs` entry and overlay) once
   * its session in this tab has closed, on the handler's backoff, as a drop
   * after a session does; `close()` stops it. The push calls it once the
   * canvas's last owed document is answered, and does not wait for it.
   */
  dropOwed: (canvasId: string) => void;
  /** Stops every drop still waiting: for a session to close, or to be tried again. */
  close: () => void;
};

/** What the removal handler works with (sync spec §8, "The removal handler"). */
export type RemovalHandlerDeps = {
  /** The exchange's dependencies: a kept history is exchanged through `exchangeDocs`, and the canvas's live copy is read through `live`. */
  exchange: ExchangeDocsDeps;
  /** Closes the tab's live copy of a dropped history, if one is open (part D's). */
  closeLive: (docId: string) => void;
  /** Asks the push to run, once a kept history stops waiting (rows committed while it waited were skipped). */
  schedulePush: () => void;
  /** Stops a kept history's exchange: the client's lifetime, aborted by `close()`. */
  signal?: AbortSignal;
};

/**
 * The removal handler (sync spec §8): the histories waiting for it, and the
 * judgment of one against its canvas.
 */
export type RemovalHandler = {
  /** The histories waiting to be judged: the push skips them and an exchange's canvas step excludes them. */
  waiting: ReadonlySet<string>;
  awaiting: (docId: string) => boolean;
  /** Keeps a history waiting until it is judged (a `removed` event before `caughtUp`, an entry listed `removed` before its canvas's answer is stored). */
  defer: (docId: string) => void;
  /**
   * Judges a history now: its node missing from the canvas (the live copy
   * when open, else every row, `q:` included), the history's rows, `docs`
   * entry and live copy are dropped; present, it is exchanged (sent whole).
   * It waits meanwhile, and stays waiting when the judgment fails (the
   * promise rejects) or when the canvas's rows cannot be read (logged; the
   * promise resolves, nothing is dropped or sent); a second call for one
   * being judged answers the same promise.
   */
  judge: (docId: string) => Promise<void>;
  /**
   * Judges every history waiting, one after another; the first failure
   * rejects and leaves the rest waiting. `signal` (the open's run, for the
   * catch-up) also stops each judgment's exchange it starts. Answers the
   * undecided: the histories a judgment left waiting because their canvas's
   * rows could not be read (the catch-up keeps its cursor short of their
   * entries).
   */
  judgeWaiting: (signal?: AbortSignal) => Promise<ReadonlySet<string>>;
};

/** The stream events that act on a document; `open` and `lost` are the client's own (catch-up, currency). */
export type SyncDocEvent = Exclude<
  SyncStreamEvent,
  { type: "open" } | { type: "lost" }
>;

/** What `handleSyncEvent` works with (sync spec §8, "Stream events"). */
export type SyncEventDeps = {
  /** The exchange's dependencies; its `queue` writes `r:` rows and its `onDeleted` is the deletion handler. */
  exchange: ExchangeDocsDeps;
  /** The `storeId` the stream's current `open` named; null before any `open`. */
  storeId: () => string | null;
  caughtUp: () => boolean;
  removal: Pick<RemovalHandler, "defer" | "judge" | "waiting">;
  /** Stops a `changed` event's exchange: the client's lifetime, aborted by `close()`. */
  signal?: AbortSignal;
};

/** What the client knows of the tab's live documents at an `open` (part D's): the documents to bring up to the rows and exchange at once. */
export type OpenLiveDocs = LiveDocs & {
  /** The list, each canvas a loader waits for or a lease holds, and their histories. */
  openIds: () => readonly string[];
};

/** What `listSyncChanges` answers: one listing read page after page (sync spec §8, catch-up step 3.1). */
export type SyncListing = {
  /** The first page answered `reset`: the listing was read again from 0. */
  reset: boolean;
  /** The `storeId` the listing's first page answered. */
  storeId: string;
  /** The listing's first page's `headSeq`: the cursor once every answer is stored. */
  headSeq: number;
  /** Every document listed, once each, with the status of the last page that named it. */
  docs: SyncChanges["docs"];
};

/** What the catch-up reports, for the client's `$status`. */
export type SyncOpenReport = Partial<
  Pick<
    SyncStatus,
    | "world"
    | "announcedScope"
    | "listKnown"
    | "caughtUp"
    | "catchingUp"
    | "writesParked"
  >
>;

/** What one catch-up's steps 3.1 to 3.3 work with (sync spec §8, "On every `open`", step 3). */
export type CatchUpDeps = {
  /** The world the `open` matched: every page of the listing must name it. */
  world: string;
  remote: Pick<SyncRemote, "changes">;
  exchange: ExchangeDocsDeps;
  removal: Pick<RemovalHandler, "defer" | "judgeWaiting" | "waiting">;
  /** The tab's wanted documents (`OpenLiveDocs.openIds`): their SyncStep1s go right after the list's. */
  wanted: () => readonly string[];
  /** The listing has been read, every page of it: the push may send histories. */
  listingRead: () => void;
  report: (report: SyncOpenReport) => void;
};

/** What the open sequence works with (sync spec §8, "On every `open`"). */
export type SyncOpenDeps = {
  personId: string;
  remote: Pick<SyncRemote, "changes">;
  locks: LockManagerLike | null;
  timers: StorageTimers;
  live: OpenLiveDocs;
  /** The exchange's dependencies; its `requests` send under the world the `open` matched, and its `exchanged` is replaced by a new set on every `open`. */
  exchange: ExchangeDocsDeps;
  removal: Pick<RemovalHandler, "defer" | "judgeWaiting" | "waiting">;
  push: Pick<SyncPush, "schedule">;
  /** The client's `$status`: the world, `listKnown`, `catchingUp` and `caughtUp` as the sequence learns them. Must not throw. */
  report: (report: SyncOpenReport) => void;
  /** The wanted documents' exchange (step 2) answered: every document in `outcomes`, histories included, has its answer stored. Must not throw. */
  wantedExchanged: (outcomes: ReadonlyMap<string, DocExchangeOutcome>) => void;
  /** A stream event that acts on a document, once its `open` matched the world, in stream order (the client's `handleSyncEvent`). Must not throw. */
  onEvent: (event: SyncDocEvent) => void;
  /** A request of the sequence failed (the wanted documents' exchange, or the catch-up, which runs again after the backoff). Must not throw. */
  onFailed: (error: unknown) => void;
};

/** One tab's handling of the stream's `open` and `lost` (sync spec §8, "On every `open`"). */
export type SyncOpen = {
  /** The stream's listener: `open` runs the sequence, `lost` stops it, and the other events reach `onEvent` only after the `open` that matched. */
  receive: (event: SyncStreamEvent) => void;
  /** Whether the catch-up since the last `open` has read every page of its listing, with no `lost` or `stop()` since (the push's `listingRead`). */
  listingRead: () => boolean;
  /** The `storeId` the `open` that matched named; null before it and under a mismatch (`handleSyncEvent`'s `storeId`). */
  storeId: () => string | null;
  /** Stops the sequence until the next `open` (a `signed-out` rejection): no event reaches `onEvent`, no catch-up runs. */
  stop: () => void;
  /** Stops for good: waits, timers and the lock request end, and nothing runs afterwards. */
  close: () => void;
};

/** The tab's live documents (part D's), as the sync client works with them. */
export type SyncLiveDocs = OpenLiveDocs & {
  /** Closes the live copy of a document the removal handler dropped, if one is open. */
  close: (docId: string) => void;
};

/** What `createTabLiveDocs` works with (sync spec §7, "The live documents of a tab"; §6, "A live copy that opens"). */
export type TabLiveDocsOptions = {
  db: IDBDatabase;
  /** The tab's write queue: a local transaction's row goes in through `enqueueRows`, and a copy that opens applies `queuedRowsFor`. */
  queue?: Pick<RowQueue, "enqueueRows" | "queuedRowsFor">;
  /** A committed copy has no writer and checks the database identity in the same read transaction. */
  checkRead?: (tx: IDBTransaction) => Promise<void>;
  /** The clock an `l:` row is keyed with. */
  now?: () => number;
  /**
   * Whether this tab writes the canvas now (the session's `isOwner`): its
   * session holds the lock and a lease is owner, or, in a session that has
   * owned and still holds the lock, no lease is owner and every lease left is
   * still opening (a remount); beside a stale lease, never. The local
   * transactions of the canvas's document and of its histories are written
   * only then; the list's always. Read at every local transaction, inside
   * Yjs's cleanup of it, so it must not throw.
   */
  isOwner: (canvasId: string) => boolean;
};

/**
 * The tab's live documents (sync spec §7): one live `Y.Doc` per document the
 * tab has open, the sync client's `SyncLiveDocs`. Every local transaction
 * (`transaction.local`) on one becomes an unacked `l:` row, queued in the
 * same turn, while the document's writes are on (`TabLiveDocsOptions.isOwner`;
 * the list always); an update applied to it (`Y.applyUpdate`, whatever the
 * origin) writes nothing. The first local transaction while its writes are
 * off marks the copy diverged: it writes nothing more and closes once that
 * transaction has ended.
 */
export type TabLiveDocs = SyncLiveDocs & {
  /**
   * The document's live copy: every row of it, `q:` rows included, then the
   * rows of it still in the write queue (queued or being written; an
   * adoption's left out), read in the same task as the load's reads
   * answered, so no row committed in between is missed. A document with no
   * rows opens empty, its root types named. Two opens of one id share one
   * copy; `openIds()` names it from the call on, `get` once it resolves.
   * Rejects for an id that names no document, rows that cannot be read
   * (nothing is kept: a later open reads them again), and a `close` before it
   * resolved. A saved-copy load may share the transaction that checked its
   * graph evidence.
   */
  open: (docId: string, transaction?: IDBTransaction) => Promise<Y.Doc>;
  /**
   * Runs `change` on the open live copy in one local transaction, and
   * resolves once the row it wrote has committed (the write queue's
   * `enqueueRows`), at once when it changed nothing. Rejects, running
   * nothing, when the document is not open or its copy diverged, or with
   * `NotCanvasWriterError` while its writes are off. Never call it from inside another transaction
   * of the document: the row is queued when the outer one ends.
   */
  write: (docId: string, change: (doc: Y.Doc) => void) => Promise<void>;
  /** Applies a structural history step and captures its UndoManager's exact row wait. */
  captureHistoryRow: (
    docId: string,
    step: StructuralHistoryStep
  ) => { applied: boolean; committed: Promise<void> | null };
  /** Arming is synchronous. The returned function stops observation and waits for the exact node-removal rows. */
  captureNodeRemovalRows: (
    docId: string,
    targets: readonly ExactGenerationTarget[]
  ) => () => Promise<void> | null;
  /**
   * Calls `listener` with the document's id each time a local transaction's
   * row is queued, in the same turn (the synced `save`'s "this tab wrote
   * canvas rows since its last write of them", §7); answers the function that
   * stops it. A listener that throws is logged; the row stays queued.
   */
  onLocalRows: (listener: (docId: string) => void) => () => void;
};

/** What `createSyncedHistories` works with (sync spec §7, "Histories"): one lease's side, over the tab's live documents. */
export type SyncedHistoriesOptions = {
  canvasId: string;
  /** The tab's history record queue, shared by every session: one task at a time per record. */
  queue: RecordQueue;
  /** The tab's live documents: each history is opened, read and written through its live copy. */
  live: Pick<TabLiveDocs, "open" | "get" | "write" | "close">;
  /** The session's owner check: resolves while the lease is owner, rejects otherwise. Asked when a write is asked for. */
  assertOwner: () => Promise<void>;
  /** False once the lease is released: nothing is published then, and no live copy is opened for a read. */
  isLive: () => boolean;
  /** Stamps the empty record a hydrate publishes for an absent history, and the one `replaceUnreadable` writes. */
  now: () => number;
};

/** What one tab's sync client works with (sync spec §8): the device store, the remote, and part D's live documents and sessions. */
export type SyncClientDeps = {
  personId: string;
  /** `openPersonDatabase`'s answer; the client never closes it. */
  database: PersonDatabase;
  /** `createRowQueue`'s answer, whose `onCommitted` calls the client's `committed`. */
  queue: RowQueue;
  remote: SyncRemote;
  locks: LockManagerLike | null;
  timers: StorageTimers;
  now: () => number;
  /** `navigator.onLine` in the app: a wait answers `copy` at once while it is false. */
  isOnline: () => boolean;
  /** The tab's live documents: `openIds()` names every document live in the tab (each one is brought up to its rows and exchanged at every `open`). */
  live: SyncLiveDocs;
  /** Relays an update this tab wrote as an `l:` or `x:` row to the other tabs (part D's BroadcastChannel). The bytes are the row's own. */
  relay: (docId: string, update: Uint8Array) => void;
  /** Whether a canvas is open in this tab, and when its session closes. */
  sessions: CanvasSessionsLike;
  /** Canvases this tab removed itself (§7 `remove`): their deletion fires no `onCanvasDeleted`. */
  removedHere: (canvasId: string) => boolean;
  /** The device's label, read at each marked request (versions spec §8); normalized by the offline state. */
  device: () => string;
  /**
   * The "sent out" check's read (versions spec §2): whether a document is
   * left that a sender would send marked now. `hasOfflineChangedDocs` when
   * absent; a test passes one it holds.
   */
  readOfflineChangedDocs?: (deps: OfflineChangedDocsDeps) => Promise<boolean>;
};

/** One tab's sync client (sync spec §8): the sync handle, and what part D wires to it. */
export type SyncClient = Omit<SyncHandle, "restoreVersion"> & {
  awaitingRemoval: (docId: string) => boolean;
  /** Confirm a listed canvas that has no committed graph or create overlay yet. */
  confirmEmptyCanvas: (canvasId: string) => void;
  restoreVersion: (
    request: RestoreVersionRequest,
    protect?: ProtectVersionRestore
  ) => ReturnType<SyncHandle["restoreVersion"]>;
  /** Wire as the queue's `onCommitted`: applies `x:` and `r:` rows to the live copies, relays `x:` and `l:` rows, and pushes after `l:` rows. Never throws. */
  committed: (batch: CommittedRows) => void;
  /** Starts listening to the remote (opens the stream). */
  start: () => void;
  /**
   * The push's `now()` (`account.pending()`, §7), waited for at most
   * `SYNC_PENDING_PUSH_MS`: resolves once that push ended or the time ran
   * out (the push goes on). While the stream is down it sends no history;
   * before any `open` matched, while stopped (`signed-out`, `world-mismatch`)
   * and once closed there is no push: it resolves at once and sends nothing.
   * Never rejects.
   */
  pushNow: () => Promise<void>;
  /**
   * A fresh exchange of the list (the cleanup pass's recovered canvases,
   * §11), at normal priority, whether or not the list is current: true once
   * its answer is stored (`ok` or `pulled`), so the list's live copy holds
   * the server's entries when it resolves (the `x:` row is applied in its
   * commit). False, sending nothing, while the stream is not open (before
   * the first `open` matched, after a `lost` or a stop, once closed), and
   * when the request fails. Never rejects.
   */
  exchangeList: () => Promise<boolean>;
  /**
   * The server's whole copy of one document (the device's rebuild of a
   * document whose rows cannot be read, sync spec §11's daily pass): one
   * exchange with an empty state vector, at normal priority, whose answer is
   * not stored (`readServerCopy`): its SyncStep2's bytes (an empty update for
   * a document the server never stored, or emptied), or `deleted`, once the
   * deletion handler has handled it, as an exchange's `deleted` answer is.
   * Null, sending nothing, while the stream is not open (before an `open`
   * matched, after a `lost` or a stop, once closed), for a history the
   * removal handler owns, and when the request fails. Never rejects.
   */
  serverCopy: (
    docId: string,
    signal?: AbortSignal
  ) => Promise<Uint8Array | "deleted" | null>;
  /** Stops for good: the stream, the waits (each answers `copy`), timers, the push, the deletion handler's retries and the catch-up lock request. */
  close: () => void;
  /** The tab's offline state (versions spec §2): its mark goes on every marked request, and every request's report reaches its failure rule. */
  offline: OfflineState;
};

/** `createSyncTabChannel`'s options (sync spec §7, "Tabs of one browser"). */
export type SyncTabChannelOptions = {
  /** Opens a BroadcastChannel by name: the synced kind's `channel` option. */
  channel: (name: string) => BroadcastChannelLike;
  personId: string;
};

/** What a tab posts on `flow:sync:<personId>` for an update it wrote as an `l:` or `x:` row. */
export type SyncTabUpdate = {
  type: "update";
  docId: string;
  update: Uint8Array;
};

/** What a sign-out tells the person's other tabs on `flow:sync:<personId>` (sync spec §12): `signing-out` at `beginSignOut`, `sign-out-canceled` at `cancelSignOut`. */
export type SyncTabSignOutType = "signing-out" | "sign-out-canceled";

/** A sign-out message as a tab posts it: its type is all it carries (the person is the channel's). */
export type SyncTabSignOut = { type: SyncTabSignOutType };

export type SyncTabGenerationStop = {
  type: "generation-stop";
  world: string;
  batchId: string;
};

export type SyncTabCanvasPresence = {
  type: "canvas-presence";
  tabId: string;
  canvases: readonly string[];
};

export type SyncTabGenerationSettled = {
  type: "generation-settled";
  world: string;
};

/** One tab's end of its person's channel `flow:sync:<personId>` (sync spec §7, "Tabs of one browser"). */
export type SyncTabChannel = {
  /** Posts an update this tab wrote as an `l:` or `x:` row, once the row committed: the sync client's `relay`. The bytes are copied into their own buffer first. Does nothing after `close()`. */
  relay: (docId: string, update: Uint8Array) => void;
  /** Calls `listener` with each update another tab of the person relays (never this tab's own); answers the function that stops it. */
  onUpdate: (
    listener: (docId: string, update: Uint8Array) => void
  ) => () => void;
  /** Posts `{ type }` to the person's other tabs (sync spec §12, "Sign-out"). Does nothing after `close()`. */
  postSignOut: (type: SyncTabSignOutType) => void;
  /** Calls `listener` with the type of each well-formed sign-out message another tab of the person posts (never this tab's own); answers the function that stops it. */
  onSignOut: (listener: (type: SyncTabSignOutType) => void) => () => void;
  postGenerationStop: (world: string, batchId: string) => void;
  onGenerationStop: (
    listener: (world: string, batchId: string) => void
  ) => () => void;
  /** Announces a committed presence record on the existing person channel. */
  postCanvasPresence: (tabId: string, canvases: readonly string[]) => void;
  postGenerationSettled: (world: string) => void;
  onGenerationSettled: (listener: (world: string) => void) => () => void;
  /** Closes the channel: nothing is posted or heard after it, not even a relay already on its way. */
  close: () => void;
};

/**
 * What `startSyncedTab` works with (sync spec §7, `createSyncedFlowStorage`):
 * the person, whose id has resolved, the device's stores and network, and
 * the synced kind's hooks. The canvas sessions' three are Task D8's.
 */
export type SyncedTabOptions = {
  personId: string;
  /**
   * The account's `recover(signedIn)` (§12), run first: it finishes a
   * `forget` or a sign-out a closed tab left half-done before anything
   * opens the database.
   */
  recover: () => Promise<void>;
  /**
   * The tab's shared hold of the editing lock (`EditingLock.hold`), taken
   * after `recover` and before the database opens. "signing-out": a
   * sign-out holds or waits for the lock, and the tab opens nothing.
   */
  holdEditing: () => Promise<EditingHold | "signing-out">;
  indexedDB: IDBFactory;
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  timers: StorageTimers;
  isOnline: () => boolean;
  /** Updated Muse tabs publish presence even while their lease mode is bridge. */
  canvasPresence?: { mayEdit: () => boolean };
  canEnqueueGeneration?: (
    world: string,
    operation: GenerationCommand["operation"]
  ) => boolean;
  remote: SyncRemote;
  /** Opens a BroadcastChannel by name: the tab channel's. */
  channel: (name: string) => BroadcastChannelLike;
  /** Called once when the person's database is lost (`versionchange`, or the browser's own `close`): the tab reloads (§6). */
  reload: () => void;
  /** The live documents' `isOwner`, the session's: whether this tab writes the canvas now (a lease is owner, or, in a session that has owned and holds the lock, no lease is owner and every lease left is still opening). Read inside Yjs's cleanup: must not throw. */
  isOwner: (canvasId: string) => boolean;
  /** The client's `sessions`: whether a canvas is open in this tab, and when its session closes. */
  sessions: CanvasSessionsLike;
  /** The client's `removedHere`: canvases this tab removed itself. */
  removedHere: (canvasId: string) => boolean;
  /** The client's `device`: the device's label, read at each marked request. */
  device: () => string;
  /** The list changed from elsewhere: a stream or exchange row of it committed, or another tab's relayed update of it was applied. Must not throw. */
  onListChange: () => void;
  /** The client's `onChangeRefused`. */
  onChangeRefused: (docId: string) => void;
  /** The client's `onCanvasDeleted`. */
  onCanvasDeleted: (canvasId: string) => void;
  /** The client's `onVersionsSaved`: the note after a reconnect (versions spec §2). */
  onVersionsSaved: (saved: VersionsSaved) => void;
  /** Another tab's sign-out message on the tab channel (§12), heard from the channel's opening, before the start-up has answered. Must not throw. */
  onSignOut: (type: SyncTabSignOutType) => void;
  /** The write queue's `onOverlaysCommitted`: the canvases whose newest queued overlay a committed batch held. Must not throw. */
  onOverlaysCommitted: (canvasIds: readonly string[]) => void;
};

/** One started tab of the synced kind: its connection, write queue, live documents (the list open), channel and sync client. */
export type SyncedTab = {
  personId: string;
  /** The tab's shared hold of `flow:editing:<personId>`, under which its database is open (§12); a sign-out lets go of it for now and may take it again (`letGo`, `takeAgain`). */
  editing: EditingHold;
  database: PersonDatabase;
  presence?: ReturnType<typeof createCanvasPresence>;
  generationOutbox: GenerationOutbox;
  queue: RowQueue;
  live: TabLiveDocs;
  channel: SyncTabChannel;
  /** Started: it listens to the remote's stream. */
  client: SyncClient;
  /** Stops the tab for good: the client, the channel, the write queue (its unwritten batches are dropped), every live copy, the connection (without `reload`), and then its editing hold. */
  close: () => void;
};

/**
 * What `createSyncedFlowStorage` answers: a `FlowStorage` whose `account`,
 * `sync`, `adopt`, `wasMoved`, `replaceRefusal` and `reopen` are always
 * there, and `close()`, which stops its tab for good (now, or once a
 * start-up under way finishes), so a test leaves no stream, client or
 * connection running.
 */
export type SyncedFlowStorage = FlowStorage & {
  /** Private rich-text drafts kept in this person's existing device database. */
  promptRecovery?: PromptRecoveryStorage;
  /** A readable, acknowledged local mirror. It cannot certify first-share eligibility. */
  readShareManifest?: (
    canvasId: string
  ) => Promise<SharedCanvasManifest | null>;
  /** Exact, durable attached card and History revisions after a save/send barrier. */
  readShareSelection?: (
    canvasId: string,
    cards: readonly { nodeId: string; incarnation: NodeIncarnation }[]
  ) => Promise<
    | {
        nodeId: string;
        incarnation: NodeIncarnation;
        historyRevision: string;
      }[]
    | null
  >;
  account: AccountHandle;
  sync: SyncHandle;
  /** Reads the enrollment scope only under a real shared hold and a readable committed list. */
  readLocalCopyScope: (
    personId: string,
    signal: AbortSignal
  ) => Promise<{ world: string; storeId: string } | null>;
  generation: {
    outbox: () => Promise<GenerationOutbox>;
    openProtected: (
      scope: ProtectedGenerationOpen
    ) => Promise<GenerationOutbox | null>;
    hasRetainedGeneration: (world: string) => Promise<boolean>;
    readProtectedInput: (input: {
      world: string;
      hash: string;
      command: GenerationCommand;
    }) => Promise<Blob | undefined>;
    discardDiagnostic: (
      session: GenerationCommandSession,
      expected: ProtectedDiagnosticSelection,
      signal: AbortSignal
    ) => Promise<boolean>;
    /** Checks the original incarnation against the server's sync document. */
    confirmTarget: (
      target: GenerationTarget,
      signal: AbortSignal
    ) => Promise<"current" | "missing" | "gone" | "unavailable">;
    /** The retained bytes for generation uploads, with no remote fallback. */
    readLocalMedia: (hash: string) => Promise<Blob | undefined>;
    send: (options?: {
      resume?: boolean;
      signal?: AbortSignal;
    }) => Promise<{ nextAttemptAt: number | null }>;
  };
  canvases: Required<
    Pick<
      FlowStorage["canvases"],
      "adopt" | "wasMoved" | "replaceRefusal" | "reopen"
    >
  >;
  close: () => void;
};

/**
 * What one person's database holds that the server may lack, from this
 * device alone (`readDatabasePending`; sync spec §7, `pendingFor`).
 */
export type DatabasePending = {
  /** Documents holding an unacked `l:` row or a `q:` row, each once. */
  changes: number;
  /** Open batches this device drives, read from the canvas documents' ledgers. */
  runs: number;
  /** Unacknowledged device generation commands, including parked ones. */
  generationCommands: number;
  /** The logical identities of pending commands across both legacy layouts. */
  generationIdentities?: ReadonlySet<string>;
  offerDue: boolean;
  /** The hashes in `meta.refusedFiles` that a document of the database refers to. */
  refusedReferenced: ReadonlySet<string>;
};

/** A frozen submission before binding it to the first observed server store. */
export type GenerationIntent = Omit<GenerationPut, "firstAttemptStoreId">;

/** An owner observation may survive without a usable execution store identity. */
export type GenerationObservation = GenerationAccepted | GenerationRecovery;

export type ObservedGeneration = {
  personId: string;
  world: string;
  accepted: GenerationObservation;
};

export type GenerationCommandSession = {
  personId: string;
  world: string;
  storeId: string;
};

export type ProtectedGenerationOpen = GenerationCommandSession & {
  generation?: GenerationCapability;
  /** Aborts when the stream, catch-up, or write grant ends. */
  signal: AbortSignal;
  /** The exact write grant published in the current generation session. */
  verification: AbortSignal;
};

type GenerationCommandState = {
  version: 1;
  personId: string;
  world: string;
  batchId: string;
  revision: number;
  assetIds: readonly string[];
  firstAttempt: { storeId: string; at: number } | null;
  failures: number;
  retryAt: number | null;
  lastDiagnostic: string | null;
  /** Store that returned a verified missing read for a previously attempted ID. */
  missingFromStore?: string;
};

export type GenerationCommand = GenerationCommandState &
  (
    | {
        operation: "submit";
        intent: GenerationIntent;
        model3dCreationRevision?: typeof MODEL3D_CREATION_REVISION;
      }
    | {
        operation: "stop";
        intent: GenerationIntent | GenerationObservation;
      }
    | {
        operation: "action";
        intent: GenerationObservation;
        action: GenerationActionCommand;
        /** Explicit retry authorization for this observed store, outside the first attempt. */
        retryStoreId?: string;
      }
  );

export type GenerationActionReceipt = GenerationActionCommand & {
  status: "action";
  batchId: string;
  receipt: string;
};

export type GenerationCommandReply = GenerationAck | GenerationActionReceipt;

type GenerationRemoteRequest = {
  session: GenerationCommandSession;
  batchId: string;
  signal: AbortSignal;
};

export type GenerationRemoteFailure =
  | { kind: "retry"; diagnostic: string }
  | {
      kind: "blocked";
      diagnostic:
        | "authentication"
        | "store_reset"
        | "upgrade_required"
        | "world_mismatch";
    };

export type GenerationRemoteReply =
  | { kind: "reply"; value: unknown }
  | GenerationRemoteFailure;

/** The adapter uses only the matched, authenticated session in each request. */
export type GenerationCommandRemote = {
  /** Notify the adapter after the blocked revision has been durably parked. */
  onParked?: (
    session: GenerationCommandSession,
    diagnostic: Extract<
      GenerationRemoteFailure,
      { kind: "blocked" }
    >["diagnostic"],
    verification?: AbortSignal
  ) => void;
  /** Flush the target and retain/upload required files before a first PUT can leave. */
  prepare?: (
    request: GenerationRemoteRequest & {
      command: Extract<GenerationCommand, { operation: "submit" }>;
    }
  ) => Promise<{ kind: "ready" } | GenerationRemoteFailure>;
  send: (
    request: GenerationRemoteRequest &
      (
        | {
            operation: "submit";
            body: GenerationPut;
            model3dCreationRevision?: typeof MODEL3D_CREATION_REVISION;
          }
        | { operation: "stop"; body: GenerationStop }
        | { operation: "action"; body: GenerationActionCommand }
      )
  ) => Promise<GenerationRemoteReply>;
  /** Observe an attempted submit by its immutable batch ID before preparing a replay. */
  read?: (
    request: GenerationRemoteRequest
  ) => Promise<GenerationRemoteReply | { kind: "missing" }>;
};

export type GenerationOutbox = ReturnType<typeof createGenerationOutbox> & {
  listDiagnostics?: (world: string) => Promise<{
    commands: ProtectedGenerationCommand[];
    stages: ProtectedGenerationMigration[];
  }>;
};

/** What one offer pass did (`runOfferPass`; sync spec §11, "Offering files"). */
export type OfferPassResult = {
  /** It asked the server about every file the person's documents refer to that this device holds, and queued every one the server lacks. False: it could not (offline, a failed `missing`, …), and `pending()` answers `checked: false`. */
  checked: boolean;
  /** Queue entries it wrote (a parked one unparked among them). */
  queued: number;
};

/** The synced kind's offer passes, one at a time (`createOfferPasses`). */
export type OfferPasses = {
  /** A pass that reads after this call: one started now, or, while one runs, the next one, shared by every offer meanwhile. */
  offer: () => Promise<OfferPassResult>;
};

/** What the synced kind's cleanup pass keeps (`readDeviceMediaReferences`; sync spec §11, "The device's cleanup pass"). */
export type DeviceMediaReferences = {
  /** Every asset id the person databases read, the legacy stores and the upload queue name. */
  references: Set<string>;
  /** The people whose database was skipped, its registry entry marked `signingOut`: the pass then deletes nothing that run. */
  skipped: string[];
};

/** A canvas document the cleanup pass may relist (`readRelistCandidates`; sync spec §11, "Recovered canvases"). */
export type RelistCandidate = {
  canvasId: string;
  /** The nodes its document holds: the relisted entry's `nodeCount`. */
  nodeCount: number;
};

/** A document whose rows a live copy cannot load (`readUnreadableDocs`), as the device's rebuild judges it. */
export type UnreadableDoc = {
  docId: string;
  /** Every row key it holds, in key order: the rebuild drops exactly these, or nothing. */
  rowKeys: string[];
  /** Every row is a well-formed row the server holds: `f`, `r:`, `x:` or an acked `l:` (never an unacked `l:`, a `q:`, a stored value that is not a row, or a key that is no row key). */
  sent: boolean;
};

/**
 * What `rebuildDocFromServer` did: `rebuilt` (the rows are the server's copy
 * now), or why every row stayed: `rows-changed` (not the rows judged),
 * `unsent` (a row the server does not hold), `server-lacks` (the copy is
 * empty, does not load, or lacks what a row holds).
 */
export type RebuildOutcome =
  | "rebuilt"
  | "rows-changed"
  | "unsent"
  | "server-lacks";

/** The recovered canvases' relist after a cleanup pass (`createRelistAfterPass`; sync spec §11). */
export type RelistAfterPass = {
  /** Waits until caught up (no lock held), then relists; one at a time, so while one waits or runs this answers it. Never rejects. */
  afterPass: () => Promise<void>;
};

/** The synced kind's `onRefused` and the wait for what it records (`createRefusalRecorder`). */
export type RefusalRecorder = {
  /** The media's `onRefused(personId, hash)`: never throws. */
  onRefused: (personId: string, hash: string) => void;
  /** Resolves once every refusal reported so far is recorded, or its record failed (logged). */
  recorded: () => Promise<void>;
};

/** A tab's shared hold of the editing lock `flow:editing:<personId>` (sync spec §12). */
export type EditingHold = {
  /** Lets go of the hold for good (the tab's close), and takes a `takeAgain` still waiting out of the line; a second call does nothing. */
  release: () => void;
  /** Lets go of the lock for now (a sign-out, §12), keeping the hold: `takeAgain` asks for it again. Does nothing while it holds nothing. */
  letGo: () => void;
  /**
   * Asks for the lock shared again, waiting in line (a sign-out's exclusive
   * request may still hold it), and resolves once it holds it: at once while
   * it still does, and, holding nothing, after `release` or when the browser
   * refuses the request (logged).
   */
  takeAgain: () => Promise<void>;
};

/** A sign-out's exclusive request for the editing lock (sync spec §12, "Sign-out" step 1; `EditingLock.askExclusive`). */
export type ExclusiveEditing = {
  /**
   * Resolves once the lock is held exclusively (every tab of the person let
   * go of its shared hold); at once without Web Locks. Rejects when the
   * browser refuses the request, or when `release` took it out of the line.
   */
  granted: Promise<void>;
  /** Takes the request out of the line while it waits, or lets go of the lock once held; a second call does nothing. */
  release: () => void;
};

/** What `createEditingLock` works with. */
export type EditingLockOptions = {
  /** The browser's Web Locks; null without them, and then there is no editing lock (§12). */
  locks: LockManagerLike | null;
  /** The storage's `reload`: a tab waiting out a sign-out reloads once the lock is granted to it, or once that sign-out is canceled. */
  reload: () => void;
  /** The storage's life: once it aborts, a tab's wait for the lock leaves the line and reloads nothing, and a sign-out's exclusive request lets go. */
  signal: AbortSignal;
  /** Opens a BroadcastChannel by name (the storage's `channel` option): a tab waiting out a sign-out listens on the person's channel for its `sign-out-canceled`. */
  channel: (name: string) => BroadcastChannelLike;
};

/** One storage's side of the editing lock (sync spec §12, "The editing lock"; `createEditingLock`). */
export type EditingLock = {
  /** True once a sign-out was found holding or waiting for the editing lock exclusively, or while another tab's `signing-out` keeps this tab inert (`setSigningOut`): the tab shows "Signing out…" and edits nothing. */
  $signingOut: ReadableAtom<boolean>;
  /**
   * The start-up's shared hold of `flow:editing:<personId>`, asked with
   * `ifAvailable`, kept until released. "signing-out" when none was
   * available (a sign-out holds or waits for the lock exclusively), or a
   * sign-out was already found: `$signingOut` is then true and the tab
   * waits in line for a shared hold, whose grant reloads the page. Without
   * Web Locks, or when the browser refuses the request (logged), a hold of
   * nothing.
   */
  hold: (personId: string) => Promise<EditingHold | "signing-out">;
  /** An actual shared hold. Fails when locks are unavailable or refused, with no reload or fallback. */
  holdStrict: (personId: string, signal: AbortSignal) => Promise<() => void>;
  /**
   * Whether a sign-out of the person holds or waits for their editing lock:
   * a shared request with `ifAvailable` that answers none (one that is
   * granted is let go at once). When it is, `$signingOut` turns true and the
   * tab waits in line as `hold` does. False without Web Locks, or when the
   * browser refuses the request (logged).
   */
  underWay: (personId: string) => Promise<boolean>;
  /** Sets `$signingOut`: true when another tab's `signing-out` makes this tab inert, false when its `sign-out-canceled` brings this tab back without a reload (§12). */
  setSigningOut: (value: boolean) => void;
  /**
   * The sign-out's request for `flow:editing:<personId>` exclusively, waiting
   * in line (§12, "Sign-out" step 1): asked before the tab lets go of its
   * shared hold, so a tab loading in between finds it queued. Kept until
   * released or the storage's end. Without Web Locks, granted at once.
   */
  askExclusive: (personId: string) => ExclusiveEditing;
  /**
   * A shared request for `flow:editing:<personId>` that waits in line behind
   * a sign-out's exclusive request (§12): a tab asks it as it hears another
   * tab's `signing-out` and keeps it until it lets go of its hold (it may
   * keep its hold: its canvases not closed yet, or its `idle()` failed). Its
   * grant means the exclusive request left the line (canceled, or its page
   * died with no message): `gone` is called and the request lets go at
   * once. The function it answers takes the request out of the line (the
   * cancel's message came first, or the tab lets go); so does the storage's
   * close. Without Web Locks nothing is asked and `gone` is never called; a
   * request the browser refuses is logged.
   */
  whenSignOutGone: (personId: string, gone: () => void) => () => void;
};

/** What a sign-out needs of the storage's tab (`createTabSignOut`): its person, its channel, its editing hold. */
export type SignOutTab = Pick<SyncedTab, "personId" | "channel" | "editing">;

/** What `createTabSignOut` works with (sync spec §12, "Sign-out"). */
export type TabSignOutDeps = {
  localStorage: Storage;
  /** The browser's Web Locks: the registry's lock; null without them, and then no tab lets go of anything at another tab's sign-out. */
  locks: LockManagerLike | null;
  /** The storage's timers: `beginSignOut`'s wait of `SIGN_OUT_LOCK_WAIT_MS`. */
  timers: StorageTimers;
  /** The storage's editing lock: `$signingOut`, the exclusive request. */
  editing: EditingLock;
  /** The storage's tab, started when it is not up. */
  started: () => Promise<SignOutTab>;
  /** The storage's `idle()`: a tab that hears `signing-out` lets go of its hold only once it answers `{ failed: false }`. */
  idle: () => Promise<{ failed: boolean }>;
  /**
   * The canvases this tab has a session on (§12): a sign-out closes each in
   * place before anything else (`closeFlowCanvas`, as Replace closes one:
   * its editor unmounts, saving its last edit, and releases its lease) and
   * waits for its session to close, so no lease is left to write; its end
   * (a cancel, or a sign-out gone) reopens the ones it closed itself
   * (`reopenFlowCanvas`).
   */
  canvases: {
    /** The canvases with a session in this tab, open or closing. */
    open: () => string[];
    /** Closes the canvas in place; false when it was closed in place already (a Replace or a delete waiting on its session), whose closer reopens it. */
    close: (canvasId: string) => boolean;
    reopen: (canvasId: string) => void;
    /** Resolves once the canvas's session has closed. */
    whenClosed: (canvasId: string) => Promise<void>;
  };
  /** Stops the storage's tab for good (its client, channel, write queue, live copies, connection, then its hold): a tab that lets go for a sign-out writes nothing more before its reload. */
  stop: () => void;
  /** The storage's `reload`: a tab that let go of its hold reloads into "Signing out…". */
  reload: () => void;
};

/** One tab's side of sign-out (sync spec §12; `createTabSignOut`): the account's three sign-out members, the inert state, and what the tab does at another tab's message. */
export type TabSignOut = Pick<
  AccountHandle,
  "beginSignOut" | "clearSignOut" | "cancelSignOut"
> & {
  /** True while this tab takes no edit: from its own `beginSignOut` until its `cancelSignOut`, and from another tab's `signing-out` until its `sign-out-canceled` (or the reload). */
  inert: () => boolean;
  /**
   * Answers at once while no sign-out keeps this tab inert; during its own,
   * once its cancel has left the inert state and reopened the canvases it
   * closed; during another tab's, once this tab has come back and reopened
   * the canvases it closed for it; and never for a sign-out that goes on,
   * or one this tab let go for (the page reloads). The storage's
   * `lastOpened` and `setLastOpened`, the uses that open a canvas, wait on
   * it (§12).
   */
  afterSignOut: () => Promise<void>;
  /**
   * Reopens a canvas closed in place (`reopenFlowCanvas`): at once, or,
   * while the tab is inert, at the sign-out's end with the canvases it
   * closed (its cancel, or the sign-out gone): an editor that mounted then
   * could take no lease. Replace's reopen goes through it.
   */
  reopenCanvas: (canvasId: string) => void;
  /** Another tab's sign-out message, as the tab channel heard it (`SyncedTabOptions.onSignOut`). Never throws. */
  heard: (type: SyncTabSignOutType) => void;
};

/** What the synced kind's account works with (`createSyncedAccount`). */
export type SyncedAccountDeps = {
  localStorage: Storage;
  locks: LockManagerLike | null;
  /** Opens a read-only look at another person's database; the global `indexedDB` when absent. */
  indexedDB?: IDBFactory;
  /** This app recognizes protected generation data and its sign-out protocol. */
  protectedGeneration?: boolean;
  /** The storage's media stores: the upload queue and the blobs this device holds. */
  media: MediaStores;
  /** The signed-in person (the storage's `person` option). */
  person: () => Promise<string>;
  /** This browser's device id, read at every call (`storage.deviceId()`). */
  deviceId: () => string;
  /** The person's database this tab has open, or null: another person's, or this tab not up yet. */
  openDatabase: (personId: string) => IDBDatabase | null;
  /** The refusals' records (`RefusalRecorder.recorded`): waited for before a count. */
  refusalsRecorded: () => Promise<void>;
  /** The storage's editing lock: the account's `$signingOut`, and `recover`'s look at a sign-out under way. */
  editing: EditingLock;
  /**
   * Closes this storage's tab when it is the person's, with no reload (§6:
   * `forget` closes the tab's own connections first), once a start-up of
   * theirs that is opening the database has finished. `forGood` (the
   * account's `forget`): the storage also starts no tab of theirs from then
   * on. `recover`'s forgets are not for good: the start-up that runs them
   * opens the database next.
   */
  closeOwnTab: (
    personId: string,
    options: { forGood: boolean }
  ) => Promise<void>;
  /** The storage's media cleanup pass, which `recover` starts once (`{ grace: 0, force: true }`) whenever it forgot anyone, a forget finished again included (§12). */
  collectGarbage: (options: CollectGarbageOptions) => Promise<GarbageResult>;
  /** The tab's side of sign-out: the account's `beginSignOut`, `clearSignOut` and `cancelSignOut` are its. */
  signOut: Pick<TabSignOut, "beginSignOut" | "clearSignOut" | "cancelSignOut">;
  /**
   * `pending()`'s questions to the server (§7): the tab's push now (waited
   * for at most `SYNC_PENDING_PUSH_MS`), then an offer pass. Answers the
   * signed-in person and whether the pass could ask the server, or null at
   * once before the person resolves. A tab that cannot have its own (a
   * sign-out holds the editing lock, or the tab was closed) answers
   * `checked: false` at once, asking nothing. Never waits for a parked tab.
   */
  askServer: () => Promise<{ personId: string; checked: boolean } | null>;
};
