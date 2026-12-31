// The Versions panel's own words and its restore's wait (versions spec §8).
// The phrases that name a device and the failures the drawer shows too are in
// `canvasVersions/constants.ts`.

/** The orb's row that opens the open canvas's panel. */
export const VERSIONS_ACTION_LABEL = "Versions";

/** The panel's title, before the canvas's name. */
export const VERSIONS_TITLE_BEFORE = "Versions of ";

/** A side whose version holds no canvas row. */
export const HISTORY_ONLY = "History changes only";

/** A side's card count of one. */
export const ONE_CARD = "1 card";

/** A side's card count of any other number, after the number. */
export const CARDS_AFTER = " cards";

/** The panel's foot line, shown at every moment the panel is open. */
export const VERSIONS_FOOT =
  "Versions are kept 30 days; the newest 5 of a canvas usually stay longer.";

/** The list asked while the tab is offline. */
export const VERSIONS_OFFLINE = "Versions need a connection.";

/** The list's request failed in any other way. */
export const VERSIONS_FAILED = "Versions couldn't be loaded. Try again.";

/** The canvas has no version. */
export const VERSIONS_EMPTY =
  "No versions yet. A version is saved when a device comes back online with changes made offline.";

export const RESTORE = "Restore";

export const CANCEL = "Cancel";

/** The confirm's question for a restore version's side. */
export const CONFIRM_BEFORE_THE_RESTORE =
  "Restore the canvas as it was before the restore?";

/** The confirm's body for a side holding the canvas row. */
export const CONFIRM_BODY =
  "The canvas changes on every device, and anything not in this version is replaced. Undo starts over. The canvas as it is now is kept as a version first.";

/** The confirm's body for a side of histories alone: undo is untouched. */
export const CONFIRM_BODY_HISTORIES_ONLY =
  "The canvas changes on every device, and anything not in this version is replaced. The canvas as it is now is kept as a version first.";

/** A restore that wrote the canvas. */
export const RESTORED_TEXT = "Restored. Undo starts over.";

/** A restore of histories alone. */
export const RESTORED_HISTORIES_ONLY_TEXT = "Restored.";

/** The pending saves failed, or did not finish within `SAVE_WAIT_MS`. */
export const RESTORE_NOT_SAVED_TEXT = "Your last change is not saved yet";

/** The canvas's unsent changes did not reach the server within `RESTORE_SEND_WAIT_MS`. */
export const RESTORE_NOT_SENT_TEXT =
  "Your last change is not on the server yet";

/** The server no longer holds the version (`not-found`). */
export const VERSION_GONE_TEXT = "That version is gone";

/** The server refused with `runs_in_progress`. */
export const RUNS_IN_PROGRESS_TEXT =
  "Runs are in progress on cards this version doesn't have. Stop them, then restore.";

/** How long a restore waits for the canvas's unsent changes to reach the server (versions spec row 16). */
export const RESTORE_SEND_WAIT_MS = 10_000;
