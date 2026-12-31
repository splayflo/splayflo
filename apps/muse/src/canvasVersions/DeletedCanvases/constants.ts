// The words of the drawer's deleted canvases (versions spec §8, "The
// drawer"). A line for one label is that label's `VERSION_PHRASES` entry; the
// failures the Versions panel shares live in `canvasVersions/constants.ts`.

/** The section's heading. */
export const DELETED_CANVASES_HEADING = "Deleted, with a saved copy";

/** The name of a deleted canvas none of whose versions holds a name. */
export const UNTITLED_CANVAS = "Untitled canvas";

/** `elsewhere` versions of two or more labels: before the joined subjects. */
export const DELETED_WHILE_MANY_BEFORE = "Deleted while ";

/** `elsewhere` versions of two or more labels: after the joined subjects. */
export const DELETED_WHILE_MANY_AFTER =
  " were offline with changes; their copies are kept";

/** `device` versions of two or more labels: before the joined subjects. */
export const DELETED_ON_MANY_BEFORE = "Deleted on ";

/** `device` versions of two or more labels: after the joined subjects. */
export const DELETED_ON_MANY_AFTER =
  " while they were offline; changes made elsewhere are kept";

/** Between the last two joined subjects: "the iPad and the iPhone". */
export const SUBJECTS_LAST_JOIN = " and ";

/** Between the other joined subjects: "the iPad, the iPhone and another device". */
export const SUBJECTS_JOIN = ", ";

/** A deleted canvas's button, and its confirm's. */
export const RESTORE_AS_NEW = "Restore as new";

/** The confirm's question: before the canvas's name. */
export const CONFIRM_RESTORE_AS_NEW_BEFORE = "Restore ";

/** The confirm's question: after the canvas's name. */
export const CONFIRM_RESTORE_AS_NEW_AFTER = " as a new canvas?";

/** The confirm's other button. */
export const CANCEL = "Cancel";

/** A restore as new the server answered 404: the copy was pruned meanwhile. */
export const COPY_GONE_TEXT = "That copy is gone";

/** A restore as new the server answered 409 `not_deleted`. */
export const NOT_DELETED_TEXT = "This canvas is not deleted";

/** The conflict code of a canvas that is live (versions spec §5). */
export const NOT_DELETED_CODE = "not_deleted";

/** A restore as new whose new canvas this tab's list did not name in time: before the name. */
export const RESTORED_NOT_LISTED_BEFORE = "Restored as ";

/** A restore as new whose new canvas this tab's list did not name in time: after the name. */
export const RESTORED_NOT_LISTED_AFTER =
  ". It will appear in the canvas list shortly.";
