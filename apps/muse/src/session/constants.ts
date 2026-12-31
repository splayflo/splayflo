/**
 * `GET /api/me`: the check on load, the re-checks while a session screen
 * shows, and the probe after a submit or a stream start fails with no reply.
 */
export const ME_REQUEST_MS = 15_000;

export const OFFLINE_SIGN_OUT_HEADER = "X-Muse-Offline-Sign-Out";
export const OFFLINE_SIGN_OUT_VERSION = "1";

/** `POST /api/auth/sign-in/social`: no reply within this long. */
export const SIGN_IN_REQUEST_MS = 15_000;

/** `POST /api/auth/sign-out`: no reply within this long. */
export const SIGN_OUT_REQUEST_MS = 15_000;

/**
 * Leaving the page (sign-in, sign-out, "Continue as") waits at most this long
 * for the canvas saves (`storage.idle()`). A wait that runs out stops the path
 * with the "Leave anyway" toast, as a failed save does.
 */
export const SAVE_WAIT_MS = 2000;

/** localStorage: the last person signed in on this browser, `{ id, email }`. */
export const PERSON_STORAGE_KEY = "muse:person";

/** BroadcastChannel: a tab that loads signed in tells the other tabs. */
export const SESSION_CHANNEL = "muse:session";

/** Where Better Auth sends the browser back after a failed Google sign-in. */
export const SIGN_IN_ERROR_PATH = "/flow";

/** Better Auth's `?error=` codes the signed-out screen names. */
export const NOT_INVITED_ERROR = "NOT_INVITED";
export const BANNED_USER_ERROR = "BANNED_USER";

export const NOT_INVITED_TEXT =
  "This Google account isn't invited to SplayFlo.";
export const BANNED_USER_TEXT = "This account has been removed.";
export const SIGN_IN_FAILED_TEXT = "Sign-in didn't work. Try again.";
export const SIGN_OUT_FAILED_TEXT = "Sign-out didn't work. Try again.";
export const UNREACHABLE_TEXT = "Can't reach the server.";
/**
 * A leave path stopped because a canvas save failed or did not finish within
 * `SAVE_WAIT_MS` (D8). True for both, and "Leave anyway" fits both.
 */
export const UNSAVED_LEAVE_TEXT = "Your last change is not saved yet";

/** The toast's action: the same path again, without the save wait. */
export const LEAVE_ANYWAY_LABEL = "Leave anyway";

/** One toast for every leave path, so a second stop updates it in place. */
export const UNSAVED_LEAVE_TOAST_ID = "muse-unsaved-leave";
