import type { CanvasImportStop } from "@/canvasImport/types";
import { UNSAVED_LEAVE_TEXT } from "@/session/constants";

/** The orb's action beside "Export canvas" (sync spec §12). */
export const IMPORT_CANVAS_LABEL = "Import canvas";

/** The accessible name of the hidden input that takes an export's files. */
export const IMPORT_INPUT_LABEL = "An exported canvas's files";

/** The question for an export whose id the account holds (sync spec row 16). */
export const IMPORT_TAKEN_TITLE = "This canvas is already in your account";

export const IMPORT_TAKEN_TEXT = "Replace it, or import a copy beside it.";
export const IMPORT_RECOVERY_TEXT =
  "Replace this canvas with the export you picked. Confirm this export comes from a complete copy with all its cards and History.";
export const REPLACE_FROM_EXPORT_LABEL = "Replace with complete export";

/** Only a copy: the canvas is open in another tab of this browser. */
export const IMPORT_COPY_ONLY_OPEN_TEXT =
  "It is open in another tab, so it can only be imported as a copy.";

export const IMPORT_COPY_ONLY_SHARED_TEXT =
  "This canvas has an individual agent grant. Import a copy, or revoke that grant before replacing it. Connections with library access can open the copy.";

/** Only a copy: this device's copy of the canvas cannot be read. */
export const IMPORT_COPY_ONLY_UNREADABLE_TEXT =
  "This browser cannot read its copy of it, so it can only be imported as a copy.";

/** Row 16's two answers, in the spec's words. */
export const REPLACE_IT_LABEL = "Replace it";
export const IMPORT_A_COPY_LABEL = "Import a copy";

/** Every question's way out: nothing is imported. */
export const DONT_IMPORT_LABEL = "Don't import";

/** Asked before a Replace over job ledgers (sync spec §12, Import step 3). */
export const STOP_RUNS_QUESTION =
  "This canvas has runs in progress; stop them and replace it?";

export const STOP_RUNS_LABEL = "Stop them and replace";

/** Asked under "<name>: N histories cannot be read." (sync spec §7). */
export const IMPORT_WITHOUT_UNREADABLE_QUESTION = "Import it without them?";

export const IMPORT_WITHOUT_THEM_LABEL = "Import without them";

/** Before "Missing from the import: <names>." */
export const IMPORT_MISSING_PREFIX = "Missing from the import:";

/** The import failed in a way it has no words for. */
export const IMPORT_FAILED_TEXT = "Import didn't work. Try again.";

/** What each stop says (sync spec §12; the later-parts notes on part E). */
export const IMPORT_STOP_TEXT: Record<CanvasImportStop, string> = {
  "baseline-mismatch":
    "Muse couldn't confirm the existing canvas and its histories. Import a copy.",
  "replacement-pending":
    "A replacement is still awaiting confirmation. Retry the original file, or import a copy.",
  "replacement-completed":
    "The earlier replacement finished. Reopen this canvas after it syncs, then try the new import again.",
  "replacement-invalid":
    "Muse could not apply all the replacement documents. Check the original export and try again.",
  "replacement-too-large":
    "This replacement exceeds the server's import limit. Try a smaller export.",
  "recovery-export":
    "Choose a complete export of this canvas with readable History.",
  shared: IMPORT_COPY_ONLY_SHARED_TEXT,
  "generation-active":
    "Resolve this canvas's generation runs before replacing it.",
  "not-current": "Importing needs a connection",
  unsaved: UNSAVED_LEAVE_TEXT,
  "no-manifest": "Pick the export's manifest.json with its files.",
  "unreadable-export":
    "These files are not a Muse canvas export this version can read.",
  "open-elsewhere": "Not replaced: the canvas is open in another tab.",
  "unreadable-canvas":
    "Not replaced: this browser cannot read its copy of the canvas.",
  deleted: "Not replaced: the canvas was deleted meanwhile.",
  "still-closing": "Not replaced: the canvas did not close in time. Try again.",
  "signing-out": "Not imported: this browser was signing out.",
};
