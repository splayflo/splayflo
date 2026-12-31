import type { NodeIncarnation } from "@splayflo/sync";
import type { ReadableAtom } from "nanostores";
import type * as Y from "yjs";
import type { FieldClassifier } from "@/canvasDoc/types";
import type { FlowCanvasMeta, FlowCanvasSnapshot } from "@/canvases/types";
import type { StructuralHistoryStep } from "@/canvasHistory/types";
import type { FlowChatHistoryRecord } from "@/chatHistory/types";
import type { FlowLlmHistoryRecord } from "@/llmHistory/types";
import type {
  AccountHandle,
  GenerationCommandRemote,
  GenerationCommandSession,
  ProtectedGenerationOpen,
  SyncHandle,
  SyncRemote,
} from "@/storage/synced/types";
import type { FlowTextEditorHistoryRecord } from "@/textEditorHistory/types";

export type Read<T> =
  | { kind: "absent" }
  | { kind: "present"; value: T }
  | { kind: "unreadable"; reason: string };

export type LoadedCanvas = {
  snapshot: FlowCanvasSnapshot;
  fingerprint: string;
};

/**
 * What `canvases.list()` answers: a `Read`, or `unknown` when the list
 * document has never been exchanged on this device, holds no entry here and
 * this page could not exchange it (sync spec §7). The local kind never answers
 * it. A consumer that matches the answer lists every kind and ends in a
 * `never` check, so a new answer fails its typecheck.
 */
export type CanvasListRead = Read<CanvasListEntry[]> | { kind: "unknown" };

/**
 * What `canvases.load(id)` answers: a `Read`, or `waiting` for a listed canvas
 * this device holds neither rows nor an overlay of (sync spec §7). The local
 * kind never answers it. Matched like `CanvasListRead`.
 */
export type LoadedCanvasRead = Read<LoadedCanvas> | { kind: "waiting" };

/**
 * What `canvases.readForExport` answers: the snapshot as `load` gives it, and
 * the stored history record of every node the snapshot holds, exactly as
 * stored, keyed by its storage key (`canvas:<id>:node:<id>`).
 */
export type CanvasForExport = {
  snapshot: FlowCanvasSnapshot;
  histories: {
    llm: Record<string, unknown>;
    textEditor: Record<string, unknown>;
    chat: Record<string, unknown>;
  };
};

/**
 * What a canvas route's loader hands its component: the canvas, or which
 * read failed (D12). Nothing writes a canvas or a list the loader could not
 * read.
 */
export type CanvasRouteData =
  | {
      kind: "canvas";
      snapshot: FlowCanvasSnapshot;
      fingerprint: string;
      list: CanvasListEntry[];
    }
  | {
      kind: "canvas-unreadable";
      canvas: CanvasListEntry;
      reason: string;
      list: CanvasListEntry[];
    }
  | { kind: "list-unreadable"; reason: string };

export type CanvasMeta = FlowCanvasMeta;

export type CanvasListEntry = CanvasMeta & {
  /** The meta key's updatedAt, else the list's updatedAt. */
  editedAt: number;
  /** From the meta key; absent before the canvas's first save. */
  nodeCount?: number;
};

export type StoredCanvasMeta = { updatedAt: number; nodeCount: number };

export type SaveStatus = "saved" | "saving" | "failed";
export type LeaseStatus = "opening" | "owner" | "reader" | "stale";

export type RemoveResult =
  | { removed: true }
  | {
      removed: false;
      reason:
        | "open-elsewhere"
        | "has-media-jobs"
        | "not-found"
        | "list-unreadable"
        | "unreadable";
    };

export type HistoryKind = "llm" | "textEditor" | "chat";
export type HistoryRecords = {
  llm: FlowLlmHistoryRecord;
  textEditor: FlowTextEditorHistoryRecord;
  chat: FlowChatHistoryRecord;
};
export type HistoryRecordOf<K extends HistoryKind> = HistoryRecords[K];

export type FlushHandle = {
  setPending: (pending: boolean) => void;
  unregister: () => void;
};

export type CanvasHistories = {
  hydrate: <K extends HistoryKind>(
    kind: K,
    nodeId: string
  ) => Promise<Read<HistoryRecordOf<K>>>;
  update: <K extends HistoryKind>(
    kind: K,
    nodeId: string,
    change: (current: HistoryRecordOf<K> | null) => HistoryRecordOf<K> | null
  ) => Promise<HistoryRecordOf<K> | null>;
  removeOrphans: (
    liveNodeIds: ReadonlySet<string>,
    before: number
  ) => Promise<number>;
  /**
   * Deletes a record that cannot be read and shows an empty history in its
   * place; a readable or missing record is left alone. Owner only. The UI
   * asks the person first: this is the only way to lose such a history.
   */
  replaceUnreadable: (kind: HistoryKind, nodeId: string) => Promise<void>;
};

/**
 * A canvas's live document and the snapshot `load` built from it before any
 * overlay, which the editor attaches to (sync spec §7, §9).
 */
export type LeaseDocument = { doc: Y.Doc; loaded: FlowCanvasSnapshot };

/** What a `save` is for, when the kind treats it apart (sync spec §10). */
export type CanvasSaveOptions = {
  /**
   * The save of a job driver's heartbeat: its ledger write changed only the
   * batch's `drivenAt`. The synced kind writes no `editedAt` or `nodeCount`
   * for it, and never counts the rows its ledger write queued in the same
   * turn (§7). The local kind ignores it.
   */
  heartbeat?: boolean;
};

export type CanvasLease = {
  readonly canvasId: string;
  readonly status: ReadableAtom<LeaseStatus>;
  /**
   * The canvas's live document and the snapshot it was loaded as, for a kind
   * that edits a document. Null in the local kind.
   */
  readonly document: LeaseDocument | null;
  /**
   * Whether the hooks run their open-time repairs: the LLM history repair
   * and the text editor's seed. True in the local kind; a kind that runs
   * them once elsewhere answers false.
   */
  readonly repairsAtOpen: boolean;
  save: (
    snapshot: FlowCanvasSnapshot,
    options?: CanvasSaveOptions
  ) => Promise<void>;
  histories: CanvasHistories;
  whenOwner: () => Promise<void>;
  registerFlush: (flush: () => void) => FlushHandle;
  release: () => void;
};

export type FlowStorage = {
  /**
   * This browser's device id, a UUID minted once and kept in `localStorage`
   * (sync spec §6). Synchronous: it reads `localStorage`.
   */
  deviceId: () => string;
  /** The signed-in person's account, in a kind that has one; null in the local kind. */
  account: AccountHandle | null;
  /** The sync client, in a kind that syncs; null in the local kind. */
  sync: SyncHandle | null;
  canvases: {
    list: () => Promise<CanvasListRead>;
    /**
     * Builds a new list from the stored snapshots, named "Recovered canvas
     * 1, 2, …", and keeps an unreadable list's text under a backup key. A
     * readable list is returned as it is. Under the list lock.
     */
    rebuildList: () => Promise<CanvasListEntry[]>;
    lastOpened: () => Promise<string | null>;
    setLastOpened: (id: string) => Promise<void>;
    create: (input?: {
      name?: string;
      snapshot?: FlowCanvasSnapshot;
    }) => Promise<CanvasMeta>;
    rename: (id: string, name: string) => Promise<void>;
    remove: (
      id: string,
      options?: { unreadable?: boolean }
    ) => Promise<RemoveResult>;
    load: (id: string) => Promise<LoadedCanvasRead>;
    /**
     * The canvas and its current nodes' history records, for an export. The
     * local kind reads its stores, outside any lease or record queue: wait
     * for `idle()` first to see the last write.
     */
    readForExport: (id: string) => Promise<Read<CanvasForExport>>;
    lease: (id: string, fingerprint: string) => CanvasLease;
    whenClosed: (id: string) => Promise<void>;
    sessionStatus: (id: string) => ReadableAtom<LeaseStatus | "none">;
    /**
     * Whether another tab has the canvas open: this tab's session waits in
     * line for its lock (this tab only reads it), or another tab holds or
     * waits for the lock. False without Web Locks, where it cannot know.
     */
    openElsewhere: (id: string) => Promise<boolean>;
    saveStatus: (id: string) => ReadableAtom<SaveStatus>;
    /**
     * Writes a moved or imported canvas, already through
     * `prepareCanvasForAdoption`, as one batch of the write queue (sync spec
     * §7, "Adopting a canvas"). Absent in the local kind.
     */
    adopt?: (input: AdoptInput) => Promise<void>;
    /**
     * Whether a move already adopted this legacy canvas id (the person's
     * `meta.moved`, sync spec §12, the question's step 3): the move's
     * `receive` then answers `moved` without preparing anything. Absent in
     * the local kind.
     */
    wasMoved?: (legacyCanvasId: string) => Promise<boolean>;
    /**
     * The refusal `adopt` with `mode: "replace"` would make now, or null
     * (sync spec §12, Import step 3: "Replace first runs adopt's refusals",
     * so nothing is cancelled for a Replace that cannot happen). It runs
     * Replace's checks in Replace's order without closing anything; its
     * `idle()` starts the queued batches, as every `idle()` does. While a
     * sign-out keeps the tab inert it rejects with `TabInertError`, asked
     * in the turn it answers, so a caller that acts on the answer in that
     * turn never acts for a tab a sign-out made inert meanwhile. Absent in
     * the local kind.
     */
    replaceRefusal?: (canvasId: string) => Promise<ReplaceRefusal | null>;
    /** Whether this browser still has a submit or Stop for one of these live nodes. */
    hasPendingGeneration?: (
      canvasId: string,
      nodeIds: readonly string[]
    ) => Promise<boolean>;
    /** Holds protected generation targets through a destructive history step's canvas commit. */
    guardHistoryStep?: (
      canvasId: string,
      step: StructuralHistoryStep
    ) => Promise<void>;
    /** Reserves exact targets until React Flow reports that its node deletion ran. */
    reserveNodeDeletion?: (
      canvasId: string,
      nodeIds: readonly string[]
    ) => Promise<() => Promise<void>>;
    /** Holds exact cards until a server-side removal has a definitive outcome. */
    reserveRemoteNodeRemoval?: (
      canvasId: string,
      targets: readonly { nodeId: string; incarnation: NodeIncarnation }[],
      operation: { changeId: string; storeId: string }
    ) => Promise<() => Promise<void>>;
    /** Claims the persisted reservation belonging to a server Undo with a lost reply. */
    resumeRemoteNodeRemoval?: (
      canvasId: string,
      storeId: string
    ) => Promise<{
      changeId: string;
      removing: readonly { nodeId: string; incarnation: NodeIncarnation }[];
      release: () => Promise<void>;
    } | null>;
    /**
     * Reopens a canvas something in this tab closed in place
     * (`closeFlowCanvas`: a delete, a Replace) and is done with: at once,
     * or, while a sign-out keeps the tab inert (sync spec §12), at that
     * sign-out's end with the canvases it closed, since an editor mounting
     * then could take no lease (a sign-out that goes on reloads the page).
     * A canvas this tab heard deleted (`sync.onCanvasDeleted`) is never
     * reopened, by this or by any other closer: a deletion's close is for
     * good. Absent in the local kind, which has no sign-out: there the
     * closer calls `reopenFlowCanvas` itself.
     */
    reopen?: (canvasId: string) => void;
  };
  media: {
    /**
     * The blob stored under `hash`. With a remote and a signed-in person, a
     * local miss downloads it, stores it and returns it; a 404 answers
     * undefined, and a failed request rejects.
     */
    get: (hash: string) => Promise<Blob | undefined>;
    /**
     * Stores the blob under its SHA-256 and returns the hash. With a remote,
     * it also queues the file for upload, for the person signed in now,
     * unless `deviceOnly`.
     */
    put: (blob: Blob, options?: MediaPutOptions) => Promise<string>;
    /**
     * Runs a media cleanup pass when this device's last one is a day old
     * (storage seam §7). Never rejects: a pass that fails answers `stopped`.
     * `force` runs one whether or not it is due, and waits for `flow:media-gc`
     * instead of answering `running-elsewhere`; `grace: 0` deletes an
     * unreferenced blob at once (sync spec §7).
     */
    collectGarbage: (options?: CollectGarbageOptions) => Promise<GarbageResult>;
    /**
     * Asks for an upload pass now; `fresh` also starts the retry doubling
     * over. Never rejects. Without a remote it answers `no-remote` and
     * touches nothing.
     */
    sendQueued: (options?: SendQueuedOptions) => Promise<UploadPassResult>;
  };
  idle: () => Promise<{ failed: boolean }>;
};

/** What `canvases.adopt` takes (sync spec §7, "Adopting a canvas"): a moved or imported canvas. */
export type AdoptInput = {
  /** Stable importer source identity. Retries reuse their original replacement rows. */
  replacementSource?: string;
  /** The owner chose a complete export to establish the private baseline. */
  replacementRecovery?: boolean;
  canvasId: string;
  name: string;
  createdAt: number;
  /** Already through prepareCanvasForAdoption. */
  snapshot: FlowCanvasSnapshot;
  /** Keyed by node id. */
  histories: {
    llm: Record<string, FlowLlmHistoryRecord>;
    textEditor: Record<string, FlowTextEditorHistoryRecord>;
    chat: Record<string, FlowChatHistoryRecord>;
  };
  mode: "new" | "replace";
  /** Replace only. Starts follow-up work after durable adoption, inside the maintenance reservation. */
  afterReplace?: () => void;
  /** A move only: the legacy canvas id, recorded in `meta.moved` (it differs from canvasId when the move took a new id). */
  movedFrom?: string;
};

/**
 * Why a Replace cannot happen now (sync spec §7, "Adopting a canvas"; §12,
 * Import step 3), in the order Replace checks; the import maps each to what
 * it shows:
 * - `deleted`: the canvas is in this device's `deleted` store (the import
 *   takes a copy, as for an id the server reports deleted);
 * - `not-current`: `whenCanvasCurrent` answered `copy` ("Importing needs a
 *   connection");
 * - `open-elsewhere`: another tab of this browser has it open (the import
 *   offers only the copy);
 * - `unreadable`: the canvas document, or a history document of it this
 *   device holds, cannot be loaded from its rows (§7: "A history whose rows
 *   cannot be read refuses the Replace with nothing written"); only a
 *   defect leaves such a row;
 * - `unsaved`: `idle()` answered `{ failed: true }` ("Your last change is
 *   not saved yet").
 */
export type ReplaceRefusal =
  | "replacement-completed"
  | "replacement-invalid"
  | "replacement-too-large"
  | "baseline-mismatch"
  | "replacement-pending"
  | "shared"
  | "deleted"
  | "generation-active"
  | "not-current"
  | "open-elsewhere"
  | "unreadable"
  | "unsaved";

/** A canvas of the local kind, as `legacy.moveOut` hands it to `receive` (sync spec §7). */
export type LegacyCanvas = {
  canvasId: string;
  name: string;
  createdAt: number;
  /** The stored snapshot; one that cannot be read answers `unreadable` before `receive`. */
  snapshot: FlowCanvasSnapshot;
  /** Raw records under canvas:<id>:node:, keyed by node id. */
  records: {
    llm: Record<string, unknown>;
    textEditor: Record<string, unknown>;
    chat: Record<string, unknown>;
  };
};

/**
 * What `legacy.moveOut` answers. `moved` once `receive` answered `moved`, even
 * when deleting the legacy copy then fails: the canvas is in the account, so
 * the move never skips it or moves what is left as a new canvas. What is
 * left is logged, the list entry last, so the canvas stays listed and the
 * next move deletes the rest once its `receive` answers `moved`
 * (`canvases.wasMoved`). `failed`: a read or `receive` threw before that.
 */
export type MoveOutResult =
  | { moved: true }
  | {
      moved: false;
      reason: "open-elsewhere" | "unreadable" | "declined" | "failed";
    };

/** What `createLocalFlowStorage` answers: a `FlowStorage` whose data can move out (sync spec §7, §12). */
export type LocalFlowStorage = FlowStorage & {
  legacy: {
    /** `receive` answers "declined" when the person kept the canvas here; only "moved" deletes the legacy copy, and a delete that then fails still answers moved. */
    moveOut: (
      canvasId: string,
      receive: (canvas: LegacyCanvas) => Promise<"moved" | "declined">
    ) => Promise<MoveOutResult>;
    /** Every asset id a stored snapshot, listed or not, or a raw history record names. */
    mediaReferences: () => Promise<Set<string>>;
  };
};

export type PendingCount = {
  changes: number;
  uploads: number;
  runs: number;
  /** Unsent generation commands. Absent when the person has none. */
  generationCommands?: number;
  offerDue: boolean;
  refused: number;
};

/** The Web Locks surface the local kind uses (navigator.locks, or a fake). */
export type LockModeLike = "shared" | "exclusive";
export type LockInfoLike = {
  name?: string;
  mode?: LockModeLike;
  clientId?: string;
};
export type LockManagerLike = {
  request: <T>(
    name: string,
    options: {
      ifAvailable?: boolean;
      /** `"exclusive"` when absent, as Web Locks has it. */
      mode?: LockModeLike;
      signal?: AbortSignal;
    },
    callback: (lock: unknown) => Promise<T> | T
  ) => Promise<T>;
  query: () => Promise<{ held?: LockInfoLike[]; pending?: LockInfoLike[] }>;
};

export type GarbageResult =
  | {
      ran: false;
      reason: "not-due" | "running-elsewhere" | "stopped";
      detail?: string;
    }
  | {
      ran: true;
      marked: number;
      unmarked: number;
      deleted: number;
      recovered: number;
      orphanHistoriesDeleted: number;
    };

export type CollectGarbageOptions = {
  /** 0: an unreferenced blob is deleted in this pass; absent: after `MEDIA_GRACE_MS`. */
  grace?: 0;
  force?: boolean;
};

export type LocalFlowStorageOptions = {
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  /** The server's media store. Without it, media stays on the device. */
  mediaRemote?: MediaRemote;
  /** The upload schedule's timers; the global `setTimeout` by default. */
  timers?: StorageTimers;
  /** `() => navigator.onLine` by default. */
  isOnline?: () => boolean;
  /**
   * Opens the media stores and the upload queue (sync spec §7); the global
   * `indexedDB` by default. The history stores always use the global one.
   */
  indexedDB?: IDBFactory;
  /** Called when the upload pass drops a file the server refused, or one too large for it (sync spec §11). */
  onRefused?: (personId: string, hash: string) => void;
};

/** `createSyncedFlowStorage`'s options (sync spec §7). */
export type SyncedFlowStorageOptions = LocalFlowStorageOptions & {
  /** The signed-in person's id; resolves once, at the first sign-in of the page. */
  person: () => Promise<string>;
  /** Who is signed in, or null, once the session knows; resolves once per page. */
  signedIn: () => Promise<string | null>;
  localOnly?: LocalSyncedCopyOptions;
  remote: SyncRemote;
  /** Supplied by a generation-aware transport after server-mode negotiation. */
  generation?: {
    session: () => (GenerationCommandSession & { signal: AbortSignal }) | null;
    remote: GenerationCommandRemote;
    /** Recognize retained protection. Opening for writes has a separate rollout flag. */
    protectedOutbox?: {
      isCurrentPerson: (personId: string) => boolean;
    } & (
      | { allowOpening: false }
      | {
          allowOpening: true;
          authenticateOpen: (scope: ProtectedGenerationOpen) => boolean;
        }
    );
    isReadOnly?: () => boolean;
    isReadOnlyAtOpen?: () => boolean;
    onEditingModeChange?: (
      listener: (mode: "bridge" | "recovery" | "server") => void
    ) => () => void;
  };
  /** Muse's field classifier (localDataKeys, fragmentDataKeys), built on first use. */
  fields: () => Promise<FieldClassifier>;
  indexedDB?: IDBFactory;
  channel?: (name: string) => BroadcastChannelLike;
  /** The pre-sync data's reader (Muse's legacyStorage), whose references the cleanup pass keeps (§11). */
  legacy?: LocalFlowStorage;
  /** `() => location.reload()` by default. */
  reload?: () => void;
  /** The device's label for a marked request and a restore (versions spec §8), read at each; `() => SYNC_OTHER_DEVICE` by default. */
  device?: () => string;
};

/** One admitted, immutable saved-copy attempt. The app owns its grant and visibility. */
export type LocalSyncedCopyOptions = Readonly<{
  personId: string;
  world: string;
  storeId: string;
  signal: AbortSignal;
  /** Recheck the same admission proofs and account transition under the shared hold. */
  recheck: () => Promise<boolean>;
  /** Mask the view when an existing connection or account hold becomes unusable. */
  onInvalidated: () => void;
}>;
/** The part of BroadcastChannel the kind uses; the global one by default. */
export type BroadcastChannelLike = {
  postMessage: (message: unknown) => void;
  addEventListener: (
    type: "message",
    listener: (event: { data: unknown }) => void
  ) => void;
  close: () => void;
};

export type MediaPutOptions = {
  /** Keep the file on this device: never queue it for upload. */
  deviceOnly?: boolean;
};

export type SendQueuedOptions = {
  /** Start the retry doubling over, as when the browser comes back online. */
  fresh?: boolean;
};

/**
 * The server's media store, as the app reaches it (media store spec §5).
 * Any outcome other than the ones each method names rejects with a
 * `MediaRemoteError`.
 */
export type MediaRemote = {
  /** The signed-in person's id, or null. Read at each put, pass and download. */
  personId: () => string | null;
  /** The asked hashes the server holds no readable copy of for this person. */
  missing: (
    hashes: readonly string[],
    signal: AbortSignal
  ) => Promise<readonly string[]>;
  /** "stored": 200. "refused": a MediaErrorResponse that says this file will never be taken. */
  upload: (
    hash: string,
    blob: Blob,
    signal: AbortSignal
  ) => Promise<"stored" | "refused">;
  /** The bytes, checked against the hash; undefined: 404. */
  download: (hash: string, signal: AbortSignal) => Promise<Blob | undefined>;
};

/** `signed-out`: a 401. `server-full`: a 507. `failed`: anything else. */
export type MediaRemoteErrorKind = "signed-out" | "server-full" | "failed";

export type UploadPassResult =
  | {
      ran: false;
      reason: "no-remote" | "signed-out" | "offline" | "running-elsewhere";
    }
  | {
      ran: true;
      sent: number;
      alreadyHeld: number;
      refused: number;
      gone: number;
      failed: number;
      parked: number;
      /** The pass ended early: `missing` failed, a signed-out or server-full rejection, two failures in a row, or any other error. */
      stopped: boolean;
      /** The earliest `retryAt`, after the clamp, among the signed-in person's entries that are not parked; null when there are none, or when the pass stopped. */
      nextRetryAt: number | null;
    };

/**
 * The upload schedule's one timer source: `start` runs `run` after `ms` and
 * returns what cancels it. Over the global `setTimeout` by default; tests
 * pass `createFakeTimers().timers` and move the clock themselves.
 */
export type StorageTimers = {
  start: (run: () => void, ms: number) => () => void;
};

/**
 * Runs tasks one at a time per key; tasks under different keys run
 * concurrently (`storage/session/createRecordQueue`).
 */
export type RecordQueue = {
  /** `write: true` marks a write, whose failure `idle` reports. */
  run: <T>(
    key: string,
    task: () => Promise<T>,
    options?: { write?: boolean }
  ) => Promise<T>;
  /**
   * Resolves once every task queued so far, and any queued meanwhile, has
   * settled, with the error of every write that failed while it waited.
   */
  idle: () => Promise<{ errors: unknown[] }>;
};
