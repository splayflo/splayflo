import type { SYNC_DEVICE_LABELS } from "./constants";
import type { GenerationAudioAttachment } from "./generationAudioTakes";
import type {
  SharedCanvasManifest,
  SharedCanvasPolicy,
  SharedCanvasWriteOrigin,
} from "./sharedCanvasTypes";
/** A history document's three kinds: an LLM node's, a text editor's, a chat node's. */
export type HistoryDocKind = "llm" | "text" | "chat";

/** A device label the server accepts (`SYNC_DEVICE_LABELS`). */
export type SyncDeviceLabel = (typeof SYNC_DEVICE_LABELS)[number];

/** Every kind of synced document. */
export type DocKind = "list" | "canvas" | HistoryDocKind;

/** A document id, read (`parseDocId`). */
export type ParsedDocId =
  | { kind: "list" }
  | { kind: "canvas"; canvasId: string }
  | { kind: HistoryDocKind; canvasId: string; nodeId: string };

/** One message of an exchange request: a document id and one y-protocols message. */
export type ExchangeMessage = {
  docId: string;
  message: Uint8Array;
  sharedOrigin?: SharedCanvasWriteOrigin;
};

/** What the server did with one message. */
export type ExchangeStatus = "ok" | "deleted" | "refused";

/** One message of an exchange reply: two y-protocols replies for a SyncStep1, none otherwise. */
export type ExchangeReply = {
  docId: string;
  status: ExchangeStatus;
  replies: Uint8Array[];
};

/** A y-protocols message, read (`parseSyncMessage`). A SyncStep2 reads as an Update: y-protocols applies the two alike. */
export type SyncMessage =
  | { type: "step1"; stateVector: Uint8Array }
  | { type: "update"; update: Uint8Array };

/** A history version as `@splayflo/sync` reads and writes it: structural, since this package cannot import flow's types. */
export type SyncHistoryVersion = { id: string; number: number } & Record<
  string,
  unknown
>;

/** A history record as read from its document (`readHistoryDoc`); flow narrows it with its own validators. */
export type SyncHistoryRecord = {
  schemaVersion: number;
  canvasId: string;
  nodeId: string;
  selectedVersionId: string | null;
  nextVersionNumber: number;
  updatedAt: number;
  lastFinalizedGenerationCursor?: import("./generationHistoryTypes").FinalizedGenerationCursor;
  /** Newest first. */
  versions: SyncHistoryVersion[];
};

/** A version as the numbering rule sees it. */
export type NumberedVersion = {
  id: string;
  number: number;
  /** The server has confirmed this number. */
  confirmed: boolean;
  /** When it was made: `startedAt` for an LLM version, `createdAt` for a text editor's. */
  madeAt: number;
};

/** A stored document's standing: live, marked deleted for good (its canvas went), or removed as an orphan (step 4). */
export type DocStatus = "live" | "deleted" | "removed";

/** A document as the server's store holds it: the folded state, then every row after it, in order. */
export type StoredDoc = {
  state: Uint8Array | null;
  updates: Uint8Array[];
  status: DocStatus;
};

/** A document the catch-up lists: changed after the device's cursor. */
export type ChangedDoc = { docId: string; lastSeq: number; status: DocStatus };

/**
 * The storage the exchange core runs on: SQLite on the server
 * (`apps/server/src/domains/muse/sync/createSyncStore.ts`), memory in tests
 * and flow's fake server (`createMemorySyncStore`). Every member is
 * synchronous, so the core never awaits between loading a document and
 * storing what it changed. `remove` throws on a document that is absent,
 * deleted or removed, and `purge` on one not marked deleted: the core checks
 * first, so a throw means a caller skipped its check.
 */
export type SyncCoreStore = {
  storeId: () => string;
  /** null: the person has no such document. */
  load: (personId: string, docId: string) => StoredDoc | null;
  /** Live members of a batch, without reading snapshots or updates. */
  liveDocumentIds: (
    personId: string,
    docIds: readonly string[]
  ) => ReadonlySet<string>;
  /** Whether the document is marked deleted; reads one row. */
  isDeleted: (personId: string, docId: string) => boolean;
  /** Writers reserve the transaction immediately. Readers can use a deferred snapshot. */
  transaction: <T>(fn: () => T, mode?: "read") => T;
  /** The connection already has a transaction, so a new call would be nested. */
  isInTransaction: () => boolean;
  /** headSeq + 1, the row, the document's rowCount and lastSeq. */
  append: (
    personId: string,
    docId: string,
    update: Uint8Array
  ) => { seq: number; rowCount: number };
  /** The state, the document's rows up to throughSeq deleted. */
  fold: (
    personId: string,
    docId: string,
    state: Uint8Array,
    throughSeq: number
  ) => void;
  /**
   * One seq per document not already marked; upserts the row (a document
   * never written gets one) and sets deletedAt. Content stays until the
   * purge (step 4). Answers the documents it marked. `name`, the canvas's
   * list name, is written on `canvas:` rows only, the first time each is
   * marked.
   */
  markDeleted: (
    personId: string,
    docIds: readonly string[],
    name?: string | null
  ) => { docId: string; seq: number }[];
  /** The list name a deleted canvas had (`sync_docs.deletedName`), null when none or not deleted; a purge keeps it. */
  deletedName: (personId: string, canvasId: string) => string | null;
  /** Clears a deleted document's state and rows, setting purgedAt; its row stays (§11). */
  purge: (personId: string, docId: string) => void;
  /** An orphan history (§11): state and rows cleared, removedAt and a new lastSeq set, so the catch-up lists it as removed. An append later clears removedAt and starts the document fresh. */
  remove: (personId: string, docId: string) => { seq: number };
  /** Live, deleted and removed document ids starting with the prefix. */
  docIds: (personId: string, prefix: string) => string[];
  /** Every person with a list document (step 4's cleanup). */
  people: () => string[];
  /** Up to `limit` documents whose lastSeq is above `since`, in lastSeq order. */
  changesSince: (
    personId: string,
    since: number,
    limit: number
  ) => { headSeq: number; docs: ChangedDoc[]; more: boolean };
  /*
   * The saved versions (versions spec §3). "Live canvas" below is
   * `!isDeleted(personId, canvasDocId(canvasId))`; a version is listed by
   * `isListedDeletionVersion` over its rows' sides. Deleting a version deletes
   * its document rows. Newest first is by (createdAt, versionId) descending.
   */
  version: (personId: string, versionId: string) => VersionRow | null;
  /** The version of (reconnectId, canvasId) without restoredAs. */
  findVersion: (
    personId: string,
    reconnectId: string,
    canvasId: string
  ) => VersionRow | null;
  /** A new version, its bytes 0. */
  mintVersion: (version: Omit<VersionRow, "bytes">) => void;
  setVersionReason: (
    personId: string,
    versionId: string,
    reason: VersionReason,
    deletedBy: DeletedBy | null
  ) => void;
  versionDoc: (
    personId: string,
    versionId: string,
    docId: string
  ) => VersionDocRow | null;
  /** Upserts the whole row and sets the version's bytes to the sum of its rows' before and copy lengths; throws, writing nothing, for a version the person does not have. */
  saveVersionDoc: (row: VersionDocRow) => void;
  /** Deletes the canvas's oldest versions past `keep`, whole, never one of keepVersionIds; answers how many. */
  trimVersions: (
    personId: string,
    canvasId: string,
    keep: number,
    keepVersionIds: ReadonlySet<string>
  ) => number;
  /** While the person's bytes sum above maxBytes, deletes their oldest version by (createdAt, versionId), never one of keepVersionIds; answers how many. */
  trimPersonVersions: (
    personId: string,
    maxBytes: number,
    keepVersionIds: ReadonlySet<string>
  ) => number;
  /** The canvas's `reconnect` and `restore` versions, newest first, no blobs. */
  versions: (personId: string, canvasId: string) => VersionSummary[];
  /** Live canvases with a `reconnect` version of the ids, and deleted ones with a listed `deletion` version by `elsewhere` of the ids without restoredAs; canvases by id, their ids in the order asked. */
  reconnectVersions: (
    personId: string,
    reconnectIds: readonly string[]
  ) => ReconnectVersions;
  /** Each deleted canvas, by id, with its listed deletion versions without restoredAs, newest first. */
  deletedWithVersions: (personId: string) => DeletedCanvasVersions[];
  /** Every deletion version of the canvas, restored ones included, newest first. */
  deletionVersions: (personId: string, canvasId: string) => DeletionVersion[];
  /** The version's document rows with their blobs, by docId. */
  versionDocs: (personId: string, versionId: string) => VersionDocRow[];
  setRestoredAs: (
    personId: string,
    versionIds: readonly string[],
    canvasId: string,
    name: string
  ) => void;
  /** Deletes every version older than now - SYNC_VERSIONS_KEEP_MS except the newest SYNC_VERSIONS_KEEP_NEWEST of each canvas not marked deleted; answers how many. */
  pruneVersions: (personId: string, now: number) => number;
  /** Document rows after `after`, ordered by (savedAt, versionId, docId), exclusive; throws for a row whose stored references cannot be read. */
  versionReferences: (
    personId: string,
    after: VersionRowCursor | null,
    limit: number
  ) => { rows: (VersionRowCursor & { references: string[] })[]; more: boolean };
  /** Every before and copy of the canvas's `canvas:` rows, of every version of it. */
  versionCanvasStates: (personId: string, canvasId: string) => Uint8Array[];
  /** Each canvas id the person has a version of, once, sorted. */
  versionCanvasIds: (personId: string) => string[];
};

/** What one exchange changed, for the person's streams: sent only after its transaction committed. */
export type SyncEvent =
  | {
      type: "update";
      personId: string;
      docId: string;
      seq: number;
      update: Uint8Array;
    }
  | { type: "deleted"; personId: string; docId: string; seq: number }
  | { type: "removed"; personId: string; docId: string; seq: number };

/** A `changes` answer, before the caller adds its world. */
export type SyncChanges = {
  storeId: string;
  headSeq: number;
  /** The device's storeId is not this store's, or its cursor is past the head: it lists again from 0. */
  reset: boolean;
  docs: ChangedDoc[];
  more: boolean;
};

/** What one exchange answers: the replies, the events to fan out, and what it did, for the log line. */
export type ExchangeResult = {
  replies: ExchangeReply[];
  events: SyncEvent[];
  /** Device updates stored. */
  stored: number;
  /** Of those, the updates stored whole because they grew the document's pending parts. */
  pending: number;
  /** Messages answered `refused`, with Yjs's reason. */
  refused: { docId: string; reason: string }[];
};

export type NodeIncarnation = { client: number; clock: number };

export type GenerationSyncTarget = {
  canvasId: string;
  nodeId: string;
  incarnation: NodeIncarnation;
};

export type GenerationSyncNode = {
  incarnation: NodeIncarnation;
  type: string | null;
  data: Readonly<Record<string, unknown>> | null;
};

export type GenerationHistoryRead =
  | { kind: "absent" | "unreadable" | "target_gone" }
  | { kind: "present"; record: SyncHistoryRecord };

/** Synchronous domain validation of richer persisted metadata after structural checks. */
export type GenerationHistoryValidator = (record: SyncHistoryRecord) => boolean;

export type GenerationProjection = Readonly<Record<string, unknown>>;

/** Invoked after a client update integrates; null clears an unowned projection. */
export type GenerationProjectionSource = (
  target: GenerationSyncTarget & { personId: string; observed: unknown }
) => GenerationProjection | null;

/** Detached reads and bound writes, available only during the trusted transaction. */
export type GenerationMutation = {
  storeId: string;
  listNodeIds: (canvasId: string) => readonly string[];
  readNode: (canvasId: string, nodeId: string) => GenerationSyncNode | null;
  readHistory: (target: GenerationSyncTarget) => GenerationHistoryRead;
  writeHistory: (
    target: GenerationSyncTarget,
    record: SyncHistoryRecord,
    cursor?: import("./generationHistoryTypes").FinalizedGenerationCursor
  ) => GenerationHistoryRead;
  retainHistoryMedia: (
    target: GenerationSyncTarget,
    versionId: string,
    primaryAssetId: string,
    hashes: readonly string[]
  ) => boolean;
  hasHistoryAudioAttachment: (
    target: GenerationSyncTarget,
    versionId: string
  ) => boolean;
  retainHistoryAudioTakes: (
    target: GenerationSyncTarget,
    world: string,
    attachment: Omit<
      GenerationAudioAttachment,
      "personId" | "world" | "canvasId" | "nodeId" | "incarnation"
    >,
    requireExisting: boolean
  ) => boolean;
  writeProjection: (
    target: GenerationSyncTarget,
    projection: GenerationProjection | null
  ) => boolean;
  writeLegacyLedger: (
    target: GenerationSyncTarget,
    fields: Partial<
      Record<
        | "imageBatch"
        | "videoBatch"
        | "audioBatch"
        | "modelBatch"
        | "jobId"
        | "jobIds",
        unknown
      >
    >
  ) => boolean;
  touchCanvas: (target: GenerationSyncTarget, editedAt: number) => boolean;
};

export type CanvasHistoryRead =
  | { kind: "absent" | "unreadable" | "target_gone" }
  | { kind: "present"; record: SyncHistoryRecord };

/** Canvas-scoped server authority. The document returned for staging is detached from the cache. */
export type CanvasMutation = {
  storeId: string;
  duplicateTo: (
    newId: string,
    title: string,
    at: number,
    initialize?: (doc: import("yjs").Doc) => void
  ) => boolean;
  createCanvas: (title: string, at: number) => boolean;
  renameCanvas: (title: string, at: number) => boolean;
  deleteCanvas: () => boolean;
  editNote: (
    nodeId: string,
    change:
      | {
          append: string;
          origin?: {
            type: "import";
            sourceNodeId: string;
            sourceHandle: string;
            sourceRevisionKey: string;
            sourceLabel: string;
          };
        }
      | { remove: string },
    at: number
  ) => boolean;
  removeOutputVersion: (
    nodeId: string,
    id: string,
    next: string | null,
    at: number
  ) => boolean;
  selectHistory: (
    kind: HistoryDocKind,
    nodeId: string,
    id: string,
    at: number
  ) => boolean;
  /** Authoritative listing for a nondeleted canvas, even before its graph is synced. */
  readCanvasListing: () => { title: string; hasGraph: boolean } | null;
  readCanvas: () => { title: string; doc: import("yjs").Doc } | null;
  /** Complete server manifest for an owner-confirmed private baseline. */
  readManifest: () => SharedCanvasManifest | null;
  writeCanvas: (editedAt: number, announceGraph?: boolean) => boolean;
  readHistory: (kind: HistoryDocKind, nodeId: string) => CanvasHistoryRead;
  /** Seed the text History for a newly created node. Existing History is never overwritten. */
  appendChatVersion: (
    nodeId: string,
    version: SyncHistoryVersion,
    at: number
  ) => boolean;
  writeImportedHistory: (
    kind: HistoryDocKind,
    nodeId: string,
    record: SyncHistoryRecord
  ) => boolean;
  writeTextHistory: (nodeId: string, record: SyncHistoryRecord) => boolean;
  /** Applies a complete server-enrolled replacement or throws to roll back. */
  applyReplacement: (rows: readonly ExchangeMessage[]) => void;
};

/**
 * The server's exchange core (`createSyncCore`). The server's cleanup (step
 * 4) reads and writes documents only through `read`, `remove`, `relist` and
 * `purge`, so the documents the core holds in memory never disagree with the
 * store. `remove` acts only on a live history (any `HistoryDocKind`: `llm`,
 * `text` or `chat`; present, not removed, neither it nor its canvas marked
 * deleted); `relist` skips an id already in the list or whose canvas
 * document is absent, deleted or removed; `purge` acts only on a document
 * marked deleted. Anything else answers `[]` (or nothing) and writes nothing.
 */
export type SyncCore = {
  /** `offline`: the request's mark (versions spec §3), set when it carries `X-Splayflo-Offline: 1`; a marked change saves a version first. */
  exchange: (
    personId: string,
    messages: readonly ExchangeMessage[],
    offline?: OfflineMark
  ) => ExchangeResult;
  changes: (
    personId: string,
    since: number,
    storeId: string | null,
    limit: number
  ) => SyncChanges;
  /** A live document's `docJson` and `docMediaReferences` (pending bytes included), loaded through the cache; null when absent, deleted or removed. Read-only. */
  read: (
    personId: string,
    docId: string
  ) => { json: unknown; references: Set<string> } | null;
  /** Read live listing metadata and related domain grants in one synchronous snapshot. */
  readCanvasDirectory: <T>(
    personId: string,
    read: (
      storeId: string,
      listing: (
        canvasIds?: readonly string[]
      ) => ReadonlyMap<string, { title: string; editedAt: number | null }>
    ) => T,
    ...syncOnly: Extract<T, PromiseLike<unknown>> extends never ? [] : [never]
  ) => T;
  /** Owns the outermost transaction. Announce returned events only after commit. */
  mutateGeneration: <T>(
    personId: string,
    write: (mutation: GenerationMutation) => T,
    ...syncOnly: Extract<T, PromiseLike<unknown>> extends never ? [] : [never]
  ) => { value: T; events: SyncEvent[] };
  /** Owns the outermost transaction. Persist related domain rows in the callback. */
  mutateCanvas: <T>(
    personId: string,
    canvasId: string,
    write: (mutation: CanvasMutation) => T,
    ...syncOnly: Extract<T, PromiseLike<unknown>> extends never ? [] : [never]
  ) => { value: T; events: SyncEvent[] };
  /** Step 4's writes, each in one store transaction and dropping cached copies; remove and relist answer their events, purge none (a deleted document's devices already dropped it): */
  remove: (personId: string, docId: string) => SyncEvent[];
  /** Adds a "Recovered canvas N" list entry for each id not marked deleted (checked inside its own transaction), with SERVER_ORIGIN (§11). */
  relist: (personId: string, canvasIds: readonly string[]) => SyncEvent[];
  purge: (personId: string, docId: string) => void;
  /** Drops documents unused for idleMs; loading one above maxDocs drops the least recently used at once. */
  sweep: () => void;
  /** The canvas's `reconnect` and `restore` versions, newest first; [] for a deleted canvas. Reads only. */
  versions: (personId: string, canvasId: string) => VersionSummary[];
  /** Each deleted canvas with its listed deletion versions without restoredAs (the drawer). Reads only. */
  deletedVersions: (personId: string) => DeletedCanvasVersions[];
  /** The live and deleted-elsewhere canvases the reconnects saved versions of. Reads only. */
  reconnectVersions: (
    personId: string,
    reconnectIds: readonly string[]
  ) => ReconnectVersions;
  /**
   * Restores one side of a version onto its live canvas (versions spec §5,
   * "A live canvas"), in one store transaction; a refusal writes nothing.
   * Throws, writing nothing, for a saved state that does not decode.
   */
  restore: (
    personId: string,
    request: RestoreRequest,
    allowed?: () => boolean
  ) => RestoreOutcome;
  /**
   * Restores a deleted canvas as a new one (versions spec §5, "A deleted
   * canvas, restored as new"), merging every side of every deletion version
   * under a new canvas id, in one store transaction; a refusal or a repeat
   * writes nothing. Throws, writing nothing, for a saved state that does not
   * decode.
   */
  restoreAsNew: (
    personId: string,
    request: RestoreAsNewRequest,
    allowed?: () => boolean,
    onVerifiedCopy?: (canvasId: string, storeId: string) => void
  ) => RestoreAsNewOutcome;
};

export type SyncCoreOptions = {
  now: () => number;
  sharedCanvas?: SharedCanvasPolicy;
  generationProjection?: GenerationProjectionSource;
  /** Identifies immutably delivered versions for this owner's history document. */
  deliveredGenerationVersions?: (
    personId: string,
    canvasId: string,
    nodeId: string
  ) => ReadonlyMap<string, number>;
  validateGenerationHistory?: GenerationHistoryValidator;
  /** Supplied by the domain that owns the generation projection protocol. */
  hasGenerationGuard?: (projection: unknown) => boolean;
  /** `SYNC_DOC_IDLE_MS` by default. */
  idleMs?: number;
  /** `SYNC_DOC_CACHE_MAX` by default. */
  maxDocs?: number;
  /** `SYNC_VERSIONS_PERSON_MAX_BYTES` by default. */
  versionsPersonMaxBytes?: number;
};

export type VersionReason = "reconnect" | "deletion" | "restore";
export type DeletedBy = "device" | "elsewhere";
export type VersionSide = "before" | "copy";
/** A marked request's mark, as the route read it (spec §3, the core). */
export type OfflineMark = { reconnectId: string; device: SyncDeviceLabel };

/** One row of `sync_versions` (spec §3). */
export type VersionRow = {
  personId: string;
  versionId: string;
  canvasId: string;
  reason: VersionReason;
  deletedBy: DeletedBy | null;
  reconnectId: string | null;
  device: SyncDeviceLabel;
  canvasName: string | null;
  restoredAs: string | null;
  restoredName: string | null;
  restoredSide: VersionSide | null;
  restoredFromReason: VersionReason | null;
  restoredFromDevice: SyncDeviceLabel | null;
  bytes: number;
  createdAt: number;
};

/** What a saved document's states say, computed when it is saved or filled. */
export type VersionDocFacts = {
  beforeVector: Uint8Array | null;
  copyVector: Uint8Array | null;
  beforeCards: number | null;
  copyCards: number | null;
  copyDeleted: boolean | null;
  references: string[];
};

/** One row of `sync_version_docs` (spec §3). */
export type VersionDocRow = VersionDocFacts & {
  personId: string;
  versionId: string;
  docId: string;
  before: Uint8Array | null;
  copy: Uint8Array | null;
  savedAt: number;
};

/** What the listed rule reads of one document row: no blob. */
export type VersionDocSides = Pick<
  VersionDocRow,
  "docId" | "beforeVector" | "copyVector" | "copyDeleted"
> & { hasBefore: boolean; hasCopy: boolean };

/** Where a page of `versionReferences` starts: after this row. */
export type VersionRowCursor = {
  savedAt: number;
  versionId: string;
  docId: string;
};

/** One version as the panel lists it: no blob. */
export type VersionSummary = Pick<
  VersionRow,
  | "versionId"
  | "reason"
  | "device"
  | "createdAt"
  | "restoredSide"
  | "restoredFromReason"
  | "restoredFromDevice"
> & {
  docs: {
    docId: string;
    hasBefore: boolean;
    hasCopy: boolean;
    beforeCards: number | null;
    copyCards: number | null;
  }[];
};

/** One deletion version as the drawer and restore as new read it. */
export type DeletionVersion = Pick<
  VersionRow,
  | "versionId"
  | "deletedBy"
  | "device"
  | "canvasName"
  | "restoredAs"
  | "restoredName"
  | "createdAt"
> & { listed: boolean };

export type DeletedCanvasVersions = {
  canvasId: string;
  versions: DeletionVersion[];
};

/** What a device's reconnects saved: live canvases with a version, and canvases deleted elsewhere whose copy they kept. */
export type ReconnectVersions = {
  canvases: { canvasId: string; reconnectIds: string[] }[];
  deleted: { canvasId: string; reconnectIds: string[] }[];
};

/** What `restore` is asked (versions spec §4, the restore route's body). */
export type RestoreRequest = {
  canvasId: string;
  versionId: string;
  side: VersionSide;
  device: SyncDeviceLabel;
  /** The canvas document's state vector as the asking device's rows hold it. */
  stateVector: Uint8Array;
  audienceRevision?: number;
};

/**
 * What `restore` answers. `restoredAt` and `canvasUpdate` are null when no
 * canvas row was restored (histories alone); `canvasUpdate` is the canvas
 * document's `Y.encodeStateAsUpdate(doc, stateVector)` after every write. The
 * caller announces the events after it returns.
 */
export type RestoreOutcome =
  | {
      kind: "restored";
      restoredAt: number | null;
      canvasUpdate: Uint8Array | null;
      events: SyncEvent[];
    }
  | {
      kind: "refused";
      code: "not_found" | "deleted" | "runs_in_progress" | "audience_changed";
    };

/** What `restoreAsNew` is asked (versions spec §4, the restore-as-new route's body). */
export type RestoreAsNewRequest = { canvasId: string };

/**
 * What `restoreAsNew` answers: the new canvas's id and list name, and the
 * events of every document it stored and of the list entry, which the caller
 * announces after it returns. A repeat answers the earlier new canvas with no
 * events.
 */
export type RestoreAsNewOutcome =
  | { kind: "restored"; canvasId: string; name: string; events: SyncEvent[] }
  | { kind: "refused"; code: "not_found" | "not_deleted" };

/** One version in the Versions panel's list (versions spec §4, `POST /versions`): no blob. A side no row holds is null; a held side's `cards` are the canvas row's, null when only histories changed. */
export type VersionEntry = {
  versionId: string;
  reason: VersionReason;
  device: SyncDeviceLabel;
  createdAt: number;
  before: { cards: number | null } | null;
  copy: { cards: number | null } | null;
  restored: {
    side: VersionSide;
    reason: VersionReason;
    device: SyncDeviceLabel;
  } | null;
};

/** The body of `POST /versions` (spec §4). */
export type VersionsReply = { versions: VersionEntry[] };

/** One deleted canvas in the drawer's footer (spec §4, `POST /versions/deleted`): its listed deletion versions, newest first. */
export type DeletedCanvasEntry = {
  canvasId: string;
  name: string | null;
  createdAt: number;
  versions: {
    deletedBy: DeletedBy | null;
    device: SyncDeviceLabel;
    createdAt: number;
  }[];
};

/** The body of `POST /versions/deleted` (spec §4). */
export type DeletedVersionsReply = { canvases: DeletedCanvasEntry[] };

/** The body a device sends to `POST /versions/restore` (spec §4); `device` is free text the server normalizes, `stateVector` is base64. */
export type RestoreVersionBody = {
  canvasId: string;
  versionId: string;
  side: VersionSide;
  device: string;
  stateVector: string;
  audienceRevision?: number;
};

/** The body of `POST /versions/restore` (spec §4); `canvasUpdate` is base64. */
export type RestoreReply = {
  restoredAt: number | null;
  canvasUpdate: string | null;
};

/** The body of `POST /versions/restore-as-new` (spec §4). */
export type RestoreAsNewReply = { canvasId: string; name: string };
