// The words the notes, the Versions panel and the drawer share (versions spec
// §8): the notes' words, `VERSION_PHRASES` and the restores' shared failures.
// Each component's own words go in a `constants.ts` beside it.

import type { SyncDeviceLabel } from "@splayflo/sync";
import type { VersionPhrases } from "./types";

/** The note after a reconnect, one live canvas. */
export const VERSIONS_SAVED_ONE =
  "Your offline changes to 1 canvas were merged. A version was saved.";

/** The note after a reconnect, two or more live canvases: before the number. */
export const VERSIONS_SAVED_MANY_BEFORE = "Your offline changes to ";

/** The note after a reconnect, two or more live canvases: after the number. */
export const VERSIONS_SAVED_MANY_AFTER =
  " canvases were merged. A version of each was saved.";

/** The note after a reconnect, one canvas deleted on another device. */
export const DELETED_KEPT_ONE =
  "1 canvas you changed offline was deleted on another device. Your copy is kept in the canvas list.";

/** The note after a reconnect, two or more deleted canvases: after the number. */
export const DELETED_KEPT_MANY_AFTER =
  " canvases you changed offline were deleted on another device. Your copy is kept in the canvas list.";

/** The note's action when it names a live canvas: opens that canvas's Versions panel. */
export const VERSIONS_ACTION = "Versions";

/** The note's action when it names deleted canvases only: opens the canvas drawer. */
export const CANVAS_LIST_ACTION = "Canvas list";

/** The toast when another device, or another tab, restores the open canvas. */
export const RESTORED_ELSEWHERE_TEXT =
  "This canvas was restored from a version. Undo starts over.";

/** A restore (the panel's, the drawer's "Restore as new") refused while the tab is offline. */
export const RESTORE_NEEDS_CONNECTION_TEXT = "Restoring needs a connection";

/** A restore that failed in any other way, a lost answer included. */
export const RESTORE_FAILED_TEXT = "Restoring didn't work. Try again.";

/**
 * Every phrase that names one device, per label, each written out whole
 * (versions plan, settlement 12). The drawer's lines for two or more labels
 * join each label's `subject`.
 */
export const VERSION_PHRASES = {
  iPad: {
    subject: "the iPad",
    reconnected: "the iPad reconnected",
    restoredOn: "restored on the iPad",
    beforeChanges: "Before the iPad's changes",
    copy: "The iPad's copy",
    beforeRestoringCopy: "Before restoring the iPad's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before the iPad's changes",
    beforeUndoingRestore: "Before undoing the iPad's restore",
    confirmBefore: "Restore the canvas as it was before the iPad's changes?",
    confirmCopy: "Restore the iPad's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while the iPad was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on the iPad while it was offline; changes made elsewhere are kept",
  },
  iPhone: {
    subject: "the iPhone",
    reconnected: "the iPhone reconnected",
    restoredOn: "restored on the iPhone",
    beforeChanges: "Before the iPhone's changes",
    copy: "The iPhone's copy",
    beforeRestoringCopy: "Before restoring the iPhone's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before the iPhone's changes",
    beforeUndoingRestore: "Before undoing the iPhone's restore",
    confirmBefore: "Restore the canvas as it was before the iPhone's changes?",
    confirmCopy: "Restore the iPhone's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while the iPhone was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on the iPhone while it was offline; changes made elsewhere are kept",
  },
  Mac: {
    subject: "the Mac",
    reconnected: "the Mac reconnected",
    restoredOn: "restored on the Mac",
    beforeChanges: "Before the Mac's changes",
    copy: "The Mac's copy",
    beforeRestoringCopy: "Before restoring the Mac's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before the Mac's changes",
    beforeUndoingRestore: "Before undoing the Mac's restore",
    confirmBefore: "Restore the canvas as it was before the Mac's changes?",
    confirmCopy: "Restore the Mac's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while the Mac was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on the Mac while it was offline; changes made elsewhere are kept",
  },
  "Android device": {
    subject: "the Android device",
    reconnected: "the Android device reconnected",
    restoredOn: "restored on the Android device",
    beforeChanges: "Before the Android device's changes",
    copy: "The Android device's copy",
    beforeRestoringCopy: "Before restoring the Android device's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before the Android device's changes",
    beforeUndoingRestore: "Before undoing the Android device's restore",
    confirmBefore:
      "Restore the canvas as it was before the Android device's changes?",
    confirmCopy: "Restore the Android device's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while the Android device was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on the Android device while it was offline; changes made elsewhere are kept",
  },
  "Windows PC": {
    subject: "the Windows PC",
    reconnected: "the Windows PC reconnected",
    restoredOn: "restored on the Windows PC",
    beforeChanges: "Before the Windows PC's changes",
    copy: "The Windows PC's copy",
    beforeRestoringCopy: "Before restoring the Windows PC's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before the Windows PC's changes",
    beforeUndoingRestore: "Before undoing the Windows PC's restore",
    confirmBefore:
      "Restore the canvas as it was before the Windows PC's changes?",
    confirmCopy: "Restore the Windows PC's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while the Windows PC was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on the Windows PC while it was offline; changes made elsewhere are kept",
  },
  "Linux PC": {
    subject: "the Linux PC",
    reconnected: "the Linux PC reconnected",
    restoredOn: "restored on the Linux PC",
    beforeChanges: "Before the Linux PC's changes",
    copy: "The Linux PC's copy",
    beforeRestoringCopy: "Before restoring the Linux PC's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before the Linux PC's changes",
    beforeUndoingRestore: "Before undoing the Linux PC's restore",
    confirmBefore:
      "Restore the canvas as it was before the Linux PC's changes?",
    confirmCopy: "Restore the Linux PC's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while the Linux PC was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on the Linux PC while it was offline; changes made elsewhere are kept",
  },
  "Another device": {
    subject: "another device",
    reconnected: "another device reconnected",
    restoredOn: "restored on another device",
    beforeChanges: "Before another device's changes",
    copy: "Another device's copy",
    beforeRestoringCopy: "Before restoring another device's copy",
    beforeRestoringBefore:
      "Before restoring the canvas from before another device's changes",
    beforeUndoingRestore: "Before undoing another device's restore",
    confirmBefore:
      "Restore the canvas as it was before another device's changes?",
    confirmCopy: "Restore another device's copy of this canvas?",
    deletedWhileOffline:
      "Deleted while another device was offline with changes; its copy is kept",
    deletedOn:
      "Deleted on another device while it was offline; changes made elsewhere are kept",
  },
} satisfies Record<SyncDeviceLabel, VersionPhrases>;
