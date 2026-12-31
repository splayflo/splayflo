/** A sign-out under way, this tab's own or another tab's that parks this one (sync spec §12). */
export const SIGNING_OUT_TEXT = "Signing out…";

/** The accessible name of the screen "Signing out…" puts over the page. */
export const SIGNING_OUT_LABEL = "Signing out";

/** Step 3's stop: something is not on the server yet (sync spec §12). */
export const NOT_ON_SERVER_TEXT = "Some changes are not on the server yet";

/** Step 3's stop: the check could not ask the server (sync spec §12). */
export const CANNOT_CHECK_OFFLINE_TEXT = "Cannot check while offline";

/** Step 3's stop: go on, deleting what is not on the server (sync spec §12). */
export const SIGN_OUT_ANYWAY_LABEL = "Sign out anyway";

/** Step 3's stop: the way back, which cancels the sign-out. */
export const STAY_SIGNED_IN_LABEL = "Stay signed in";

/** `SignOutBusyError`: a canvas, this tab's or another's, did not let go in time (sync spec §12). */
export const TAB_BUSY_TEXT = "Another tab is still busy";

/** `cancelSignOut` rejected: the mark may stay, and a later page load may finish the sign-out. */
export const CANCEL_FAILED_TEXT =
  "Sign-out was stopped, but this browser may finish it the next time Muse opens.";

/** "This browser was last used by …": the person's database could not be judged (`indexedDB.databases()` rejected). */
export const CANNOT_LIST_DATA_TEXT =
  "This browser could not list its stored data, so nothing was deleted.";

/** The sign-out on the screens that have no orb. */
export const SIGN_OUT_LABEL = "Sign out";
