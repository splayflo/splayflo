/**
 * The restored-elsewhere toast's hold (versions spec §8, "After a restore
 * from elsewhere"), one per page: the canvas route reports each `onRestored`
 * through `notice`, and this tab's restores report themselves through
 * `begin`, then `answered` or `failed`.
 */
export type RestoreNotices = {
  /** A restore of the canvas leaves this tab: its notices are held until it ends. */
  begin: (canvasId: string) => void;
  /** The restore answered: its `restoredAt` (null for histories alone) is this tab's from now on. */
  answered: (canvasId: string, restoredAt: number | null) => void;
  /** The restore's request failed: what it held is shown. */
  failed: (canvasId: string) => void;
  /** The open canvas was restored (`onRestored`) at `restoredAt`. */
  notice: (canvasId: string, restoredAt: number) => void;
};

/** Every phrase of the panel and the drawer that names one device (versions spec §8), for one label. */
export type VersionPhrases = {
  /** The device as a sentence names it mid-line: "the iPad", "another device". */
  subject: string;
  /** A reconnect version's line in the panel. */
  reconnected: string;
  /** A restore version's line in the panel. */
  restoredOn: string;
  /** A reconnect version's `before` row. */
  beforeChanges: string;
  /** A reconnect version's `copy` row. */
  copy: string;
  /** A restore version's row, when it restored this device's copy. */
  beforeRestoringCopy: string;
  /** A restore version's row, when it restored the canvas from before this device's changes. */
  beforeRestoringBefore: string;
  /** A restore version's row, when it restored the canvas from before this device's restore. */
  beforeUndoingRestore: string;
  /** The confirm's question for a reconnect version's `before`. */
  confirmBefore: string;
  /** The confirm's question for a reconnect version's `copy`. */
  confirmCopy: string;
  /** The drawer's line for `elsewhere` deletion versions of this device. */
  deletedWhileOffline: string;
  /** The drawer's line for `device` deletion versions of this device. */
  deletedOn: string;
};
