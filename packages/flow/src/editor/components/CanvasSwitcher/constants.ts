/** How long a delete waits for this tab's session on the canvas to close (spec §6). */
export const CLOSE_WAIT_MS = 5000;

export const CANVAS_HAS_MEDIA_JOBS_MESSAGE =
  "Stop or dismiss this canvas's image or video jobs first.";
export const CANVAS_UNREADABLE_QUESTION =
  "This canvas could not be read. Delete it anyway?";
/** A canvas `load` answers `waiting` for: listed, but not on this device yet (the synced kind only, sync spec §8). */
export const CANVAS_WAITING_QUESTION =
  "This canvas has not arrived yet. Delete it anyway?";
export const CANVAS_UNREADABLE_DELETE_LABEL = "Delete";
export const CANVAS_STILL_OPEN_MESSAGE = "The canvas is still open";
export const CANVAS_STILL_CLOSING_MESSAGE =
  "The canvas is still closing — try again";
export const CANVAS_OPEN_ELSEWHERE_MESSAGE =
  "Open in another tab — close it there first.";
export const CANVAS_LIST_UNREADABLE_MESSAGE =
  "The canvas list could not be read. Reload the page.";
/** After the open canvas is deleted, the list has not arrived (`unknown`, the synced kind only): nothing opens and nothing is created. */
export const CANVAS_LIST_UNKNOWN_MESSAGE =
  "Your canvases have not arrived yet.";
/** A delete whose removal a sign-out refused: the tab turned inert while the delete waited for its close (the synced kind only, sync spec §12). */
export const CANVAS_DELETE_SIGNING_OUT_MESSAGE =
  "Not deleted: this browser was signing out.";
export const CANVAS_ACTION_FAILED_MESSAGE =
  "That did not work. Reload the page and try again.";
