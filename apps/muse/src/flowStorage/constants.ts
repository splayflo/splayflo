/** `POST`: which of the asked hashes the server holds no readable copy of. */
export const MEDIA_MISSING_PATH = "/api/muse/media/missing";
/** `PUT` and `GET` `<MEDIA_FILE_PATH><hash>`: one file, raw bytes. */
export const MEDIA_FILE_PATH = "/api/muse/media/";

/**
 * How long each media request may go without progress before the remote
 * gives up and rejects with a `failed` MediaRemoteError; the uploader then
 * tries again in a later pass, and a `get` rejects as a failed read does.
 */
export const MEDIA_DEADLINES = {
  /** `POST /api/muse/media/missing` got no complete reply. */
  missingMs: 15_000,
  /** The upload made no progress. */
  uploadIdleMs: 10_000,
  /** The complete upload reply has not arrived after the last byte. */
  uploadReplyMs: 10_000,
  /** A download received no body bytes. */
  downloadIdleMs: 20_000,
} satisfies Record<string, number>;

/** `POST`, JSON `{ since, storeId }`: the person's documents changed after `since`, with the world. */
export const SYNC_CHANGES_PATH = "/api/muse/sync/changes";
/** `POST`, the exchange's lib0-framed bytes under the world header; the reply is bytes too. */
export const SYNC_EXCHANGE_PATH = "/api/muse/sync";
/** `POST`, JSON `{ canvasId }`: the canvas's `reconnect` and `restore` versions, newest first. */
export const SYNC_VERSIONS_PATH = "/api/muse/sync/versions";
/** `POST`, JSON `{}`: each deleted canvas with its listed deletion versions. */
export const SYNC_VERSIONS_DELETED_PATH = "/api/muse/sync/versions/deleted";
/** `POST`, JSON `{ reconnectIds }`: the canvases those reconnects saved a version of. */
export const SYNC_VERSIONS_RECONNECT_PATH = "/api/muse/sync/versions/reconnect";
/** `POST`, JSON `{ canvasId, versionId, side, device, stateVector }`: restores one side of a version. */
export const SYNC_VERSIONS_RESTORE_PATH = "/api/muse/sync/versions/restore";
/** `POST`, JSON `{ canvasId }`: restores a deleted canvas as a new one. */
export const SYNC_VERSIONS_RESTORE_AS_NEW_PATH =
  "/api/muse/sync/versions/restore-as-new";

/**
 * How long each sync request may go without progress before the remote
 * gives up and rejects with a `failed` SyncRemoteError; the sync client
 * sends it again (sync spec §8, §12).
 */
export const SYNC_DEADLINES = {
  /** `POST /api/muse/sync/changes` got no complete reply. */
  changesMs: 15_000,
  /** The exchange's upload made no progress. */
  exchangeIdleMs: 10_000,
  /** The exchange's reply has not arrived after the last byte left, or after its own last bytes. */
  exchangeReplyMs: 30_000,
  /** A version route (`SYNC_VERSIONS_PATH` and the four after it) got no complete reply. */
  versionsMs: 15_000,
} satisfies Record<string, number>;

/**
 * The toast the first refused change of a page raises (sync spec §8): the
 * server would not take a document's rows, which stay on this device.
 */
export const CHANGE_REFUSED_TEXT =
  "A change could not be synced; it stays on this device, and signing out will warn";
