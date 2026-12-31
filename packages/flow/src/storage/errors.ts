import type { SyncRemoteErrorKind } from "./synced/types";
import type { MediaRemoteErrorKind, ReplaceRefusal } from "./types";

export class NotCanvasWriterError extends Error {
  override name = "NotCanvasWriterError";
}

export class CanvasLeaseReleasedError extends Error {
  override name = "CanvasLeaseReleasedError";
}

/** A history write refused: the stored record could not be read, and only `replaceUnreadable` removes it (D12). */
export class HistoryUnreadableError extends Error {
  override name = "HistoryUnreadableError";
}

/** A canvas-list write refused: the stored list could not be read, and nothing writes over it. */
export class CanvasListUnreadableError extends Error {
  override name = "CanvasListUnreadableError";
}

/**
 * A media remote request that did not end in one of its named outcomes:
 * `signed-out` (a 401), `server-full` (a 507) or `failed` (anything else).
 */
export class MediaRemoteError extends Error {
  override name = "MediaRemoteError";
  readonly kind: MediaRemoteErrorKind;

  constructor(kind: MediaRemoteErrorKind, message?: string) {
    super(message ?? kind);
    this.kind = kind;
  }
}

/**
 * A sync remote request that did not end in a reply (sync spec §8):
 * `signed-out` (a 401), `world-mismatch` (a 409), `invalid` (a 400) or
 * `failed` (anything else); the version routes add `not-found` (a 404) and
 * `conflict` (a 409 whose `code` is not `world_mismatch`, versions spec §4).
 * A `world-mismatch` carries the server's world when the answer named it (the
 * 409's `world`, a listing page's), for the client's
 * `{ kind: "mismatch", copy, server }`; null otherwise. `status` is the HTTP
 * status the answer had and `code` the body's `code`, each null when the
 * error did not come from an answer that had one (a network failure, an
 * abort).
 */
export class SyncRemoteError extends Error {
  override name = "SyncRemoteError";
  readonly kind: SyncRemoteErrorKind;
  readonly world: string | null;
  readonly status: number | null;
  readonly code: string | null;

  constructor(
    kind: SyncRemoteErrorKind,
    message?: string,
    world: string | null = null,
    details: { status?: number | null; code?: string | null } = {}
  ) {
    super(message ?? kind);
    this.kind = kind;
    this.world = world;
    this.status = details.status ?? null;
    this.code = details.code ?? null;
  }
}

export function isSyncUpgradeRequired(error: unknown): boolean {
  return (
    error instanceof SyncRemoteError &&
    error.status === 426 &&
    error.code === "client_upgrade_required"
  );
}

/**
 * A version request refused before it left: the tab is offline, or its
 * stream has not opened once (versions spec §7). Not a remote error: nothing
 * reached the server.
 */
export class SyncOfflineError extends Error {
  override name = "SyncOfflineError";
}

/**
 * A "Restore as new" the server answered whose new canvas the person's list
 * never named within the wait (versions spec §7). `canvasName` is the restored
 * canvas's name as the server answered it: the app's toast says "Restored as
 * <name>".
 */
export class RestoredNotListedError extends Error {
  override name = "RestoredNotListedError";
  readonly canvasId: string;
  readonly canvasName: string;

  constructor(canvasId: string, canvasName: string) {
    super(
      `The canvas ${canvasId} was restored as ${canvasName} but is not listed`
    );
    this.canvasId = canvasId;
    this.canvasName = canvasName;
  }
}

/**
 * A write for a canvas in the device's `deleted` store (sync spec §6, §7):
 * the write queue drops its rows and rejects its `save` with this. The save
 * status, `notify` and `idle()` treat it as not a failure (the synced kind).
 */
export class CanvasDeletedError extends Error {
  override name = "CanvasDeletedError";
  readonly canvasId: string;

  constructor(canvasId: string) {
    super(`The canvas ${canvasId} was deleted`);
    this.canvasId = canvasId;
  }
}

/**
 * An adoption of a new canvas refused (sync spec §7, "Adopting a canvas"):
 * the person's list already holds the id, and adopting it would replace
 * that entry. Nothing was written. A move takes a new id for it (§12).
 */
export class CanvasAlreadyListedError extends Error {
  override name = "CanvasAlreadyListedError";
  readonly canvasId: string;

  constructor(canvasId: string) {
    super(`The canvas list already holds ${canvasId}`);
    this.canvasId = canvasId;
  }
}

/**
 * A Replace refused before anything was written (sync spec §7, "Adopting a
 * canvas"; §12, Import step 3), for one of the refusals `replaceRefusal`
 * answers: the canvas not current, open in another tab, a document of it
 * whose rows cannot be read, or a last change not saved. A deleted canvas
 * is refused with `CanvasDeletedError`, as a new canvas's adoption is.
 */
export class CanvasReplaceRefusedError extends Error {
  override name = "CanvasReplaceRefusedError";
  readonly canvasId: string;
  readonly refusal: Exclude<ReplaceRefusal, "deleted">;

  constructor(canvasId: string, refusal: Exclude<ReplaceRefusal, "deleted">) {
    super(`Canvas ${canvasId} cannot be replaced now: ${refusal}`);
    this.canvasId = canvasId;
    this.refusal = refusal;
  }
}

/**
 * A sign-out that did not get the editing lock in time (sync spec §12,
 * "Sign-out" step 1): `beginSignOut` asked for `flow:editing:<personId>`
 * exclusively and another tab of the person still held its shared hold
 * `SIGN_OUT_LOCK_WAIT_MS` later (its `idle()` failed, or it never heard the
 * sign-out). The app says "Another tab is still busy" and cancels.
 */
export class SignOutBusyError extends Error {
  override name = "SignOutBusyError";

  constructor() {
    super(
      "Another tab is still busy: the editing lock did not come in time for the sign-out"
    );
  }
}

/**
 * An edit refused because this tab takes no edit while a sign-out is under
 * way (sync spec §12: this tab's own, from its `beginSignOut`, or another
 * tab's, from its `signing-out`): a lease throws it, and `create`,
 * `rename`, `remove` and `adopt` reject with it, writing nothing, as does
 * `replaceRefusal`, a Replace's question. Muse's move of a browser's
 * canvases stops at it, recording nothing as skipped.
 */
export class TabInertError extends Error {
  override name = "TabInertError";

  constructor(refused: string) {
    super(
      `${refused} is refused: this tab takes no edit while a sign-out is under way (sync spec §12)`
    );
  }
}
