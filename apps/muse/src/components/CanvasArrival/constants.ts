/** The index route's screen while the account's canvas list has not arrived (sync spec §12, "The routes"). */
export const NOT_ARRIVED_TEXT = "Your canvases have not arrived yet";

/** The page while the router's first load waits (final review, I1): a loader waiting for the canvases, never a blank page. */
export const OPENING_CANVASES_TEXT = "Opening your canvases…";

/** The canvas route's screen while the canvas has not arrived on this device (sync spec §12, "The routes"). */
export const WAITING_FOR_CANVAS_TEXT = "Waiting for this canvas…";

/** In `CanvasNotices` while a wait answered from this device's copy (sync spec §12, "The routes"). */
export const COPY_ONLY_TEXT =
  "Showing this device's copy — changes from other devices will appear when the connection returns";

export const SAVED_COPY_TEXT = "Viewing a saved copy · Read-only";

/** The world notice's offer, for a server in a local world (sync spec §1). */
export const USE_THIS_SERVER_LABEL = "Use this server";

/** "Use this server" was pressed and the switch failed. */
export const USE_THIS_SERVER_FAILED_TEXT =
  "Switching to this server didn't work. Try again.";

export const RETRY_LABEL = "Retry";
