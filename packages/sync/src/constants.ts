import type {
  DocKind,
  ExchangeStatus,
  HistoryDocKind,
  SyncHistoryRecord,
} from "./types";

/** The request header naming the world a device's copy belongs to. */
export const WORLD_HEADER = "X-Splayflo-World";

/** A request header a device sets while it holds an offline copy of a canvas (versions spec §4). */
export const OFFLINE_HEADER = "X-Splayflo-Offline";

/** A request header a device sets on the first exchange after it reconnects (versions spec §4). */
export const RECONNECT_HEADER = "X-Splayflo-Reconnect";

/** A request header naming the kind of device sending a request; the server reads it through `normalizeDeviceLabel` (versions spec §4). */
export const DEVICE_HEADER = "X-Splayflo-Device";

/** The id of a person's canvas list document. */
export const LIST_DOC_ID = "list";

/** The history document kinds. Keeps the tuple type: the server's Drizzle column enum reads `DOC_KINDS`. */
export const HISTORY_DOC_KINDS = [
  "llm",
  "text",
  "chat",
] as const satisfies readonly HistoryDocKind[];

/** Every document kind, in the order the server's table lists them. */
export const DOC_KINDS = [
  "list",
  "canvas",
  "llm",
  "text",
  "chat",
] as const satisfies readonly DocKind[];

/** The longest document id the server takes. */
export const SYNC_DOC_ID_MAX = 512;

/** At most this many messages in one exchange request. */
export const SYNC_MAX_MESSAGES = 200;

/** A device's request body stays under this, unless one message alone is larger (step 2). */
export const SYNC_REQUEST_MAX_BYTES = 4 * 1024 * 1024;
export const CANVAS_REPLACEMENT_MAX_ROWS = 1000;
export const CANVAS_REPLACEMENT_MAX_BYTES = 64 * 1024 * 1024;

/** A stored update larger than this goes down the stream as a `changed` doorbell, not its bytes. */
export const SYNC_STREAM_INLINE_MAX_BYTES = 256 * 1024;

/** The server drops a document from its memory after this long unused. */
export const SYNC_DOC_IDLE_MS = 10 * 60 * 1000;

/** The server keeps at most this many documents in memory, least recently used first out. */
export const SYNC_DOC_CACHE_MAX = 500;

/** How often the server drops idle documents. */
export const SYNC_SWEEP_MS = 60 * 1000;

/** The server's cleanup reads this many documents between yields (step 4). */
export const SYNC_CLEANUP_BATCH = 50;

/** The most documents one `changes` answer lists. */
export const SYNC_CHANGES_PAGE = 1000;

/** A document's rows are folded into one state when it holds this many. */
export const SYNC_FOLD_ROWS = 500;

/** The server's cleanup acts on what stayed unused this long (step 4). */
export const SYNC_CLEANUP_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

/** The versions a reader of each history kind keeps, those with the highest numbers, newest first; null keeps every one (a conversation is never trimmed). */
export const HISTORY_VERSION_CAPS = {
  llm: 50,
  text: 50,
  chat: null,
} satisfies Record<HistoryDocKind, number | null>;

/** The cap of an `llm` or `text` history: the versions with the 50 highest numbers. A `chat` history has none. */
export const SYNC_HISTORY_MAX_VERSIONS = HISTORY_VERSION_CAPS.llm;

/** The list document's one root map: canvas id → its entry. */
export const LIST_CANVASES = "canvases";
/** A list entry's fields, each one plain value in the entry's map (§2): its name, when it was made, when it was last edited and how many nodes it then held. */
export const LIST_ENTRY_NAME_KEY = "name";
export const LIST_ENTRY_CREATED_AT_KEY = "createdAt";
export const LIST_ENTRY_EDITED_AT_KEY = "editedAt";
export const LIST_ENTRY_NODE_COUNT_KEY = "nodeCount";
/** A canvas document's root maps (3.2 §1), and `canvas`, which holds only `deleted`. */
export const CANVAS_NODES = "nodes";
export const CANVAS_EDGES = "edges";
export const CANVAS_META = "canvas";
/** Set to `true` in `canvas` once the canvas is removed. */
export const CANVAS_DELETED_KEY = "deleted";
/** A history document's root maps: its plain fields, and version id → version. */
export const HISTORY_GENERATION_AUTHORITY = "generationAuthority";
export const HISTORY_FINALIZED_CURSOR = "lastFinalizedCursor";
export const HISTORY_RETAINED_MEDIA = "retainedGenerationMedia";
export const HISTORY_FIELDS = "history";
export const HISTORY_VERSIONS = "versions";
/** Set to `true` in a version's map once the server has confirmed its number. */
export const NUMBER_CONFIRMED_KEY = "numberConfirmed";
/** A history's plain fields, each one value in the `history` map. */
export const HISTORY_PLAIN_FIELDS = [
  "schemaVersion",
  "canvasId",
  "nodeId",
  "selectedVersionId",
  "nextVersionNumber",
  "updatedAt",
] satisfies readonly (keyof SyncHistoryRecord)[];

/** Each kind's root maps, named before a loaded document is read. */
export const DOC_ROOT_MAPS = {
  list: [LIST_CANVASES],
  canvas: [CANVAS_NODES, CANVAS_EDGES, CANVAS_META],
  llm: [HISTORY_FIELDS, HISTORY_VERSIONS],
  text: [HISTORY_FIELDS, HISTORY_VERSIONS],
  chat: [HISTORY_FIELDS, HISTORY_VERSIONS],
} satisfies Record<DocKind, readonly string[]>;

/** An update from another device or tab, applied on a device. Never null: Yjs tracks null. */
export const REMOTE_ORIGIN = { sync: "remote" } satisfies Record<
  string,
  string
>;
/** A device's update, applied on the server. */
export const CLIENT_ORIGIN = { sync: "client" } satisfies Record<
  string,
  string
>;
/** The server's own writes: wire repairs, number confirmations, list repairs. */
export const SERVER_ORIGIN = { sync: "server" } satisfies Record<
  string,
  string
>;

/** An exchange reply's status codes: each status's index. */
export const EXCHANGE_STATUSES: readonly ExchangeStatus[] = [
  "ok",
  "deleted",
  "refused",
];

/** The server keeps at most this many saved versions of one canvas (versions spec §5). */
export const SYNC_VERSIONS_PER_CANVAS = 50;

/** The server's version trimming keeps a saved version at least this long (versions spec §5). */
export const SYNC_VERSIONS_KEEP_MS = 30 * 24 * 60 * 60 * 1000;

/** The server's version trimming never drops the newest this many versions of a canvas (versions spec §5). */
export const SYNC_VERSIONS_KEEP_NEWEST = 5;

/** The saved versions of one person together stay under this many bytes (versions spec §5). */
export const SYNC_VERSIONS_PERSON_MAX_BYTES = 1024 ** 3;

/** At most this many canvas ids in one reconnect request (versions spec §4). */
export const SYNC_RECONNECT_IDS_MAX = 20;

/**
 * A device marks a document as changed offline once its oldest unsent change
 * has waited this long (versions spec Decisions, row 1). Only the device
 * reads it; the server trusts the mark.
 */
export const SYNC_OFFLINE_MIN_MS = 60_000;

/** The device labels the server accepts; `normalizeDeviceLabel` maps anything else to `SYNC_OTHER_DEVICE`. Keeps the tuple type. */
export const SYNC_DEVICE_LABELS = [
  "iPad",
  "iPhone",
  "Mac",
  "Android device",
  "Windows PC",
  "Linux PC",
  "Another device",
] as const satisfies readonly string[];

/** The label for a device the server cannot tell (versions spec §4). */
export const SYNC_OTHER_DEVICE = "Another device";

/** Set in a canvas document's `canvas` map when a version is restored (versions spec §5). */
export const CANVAS_RESTORED_AT_KEY = "restoredAt";

/**
 * The node data keys a restore keeps from the live node instead of the
 * saved version's: the job ledgers and run state (a restore never touches a
 * running job), and the two claim keys. Holds every key an import strips
 * (versions spec §5).
 */
export const RESTORE_KEPT_DATA_KEYS: ReadonlySet<string> = new Set([
  "generation",
  "sceneRun",
  "sceneResult",
  "imageBatch",
  "videoBatch",
  // Flow's LEDGER_DATA_KEYS.model; this package cannot import flow.
  "modelBatch",
  "audioBatch",
  "jobId",
  "jobIds",
  "runId",
  "dropActive",
  "nameClaim",
  "importClaim",
  // A Web Page node's published page: a restore keeps the page the node
  // holds now, and an import strips it.
  "page",
]);

/** A marked exchange's `X-Splayflo-Reconnect`: a UUID, in either case (versions spec §4). */
export const SYNC_RECONNECT_ID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** A restore's `stateVector`: base64 characters and at most two `=` of padding (its length is checked apart, `% 4`). */
export const SYNC_BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;
