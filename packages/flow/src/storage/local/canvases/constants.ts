import type { FlowCanvasIndex } from "@/canvases/types";

export const FLOW_CANVAS_INDEX_KEY = "flow:canvas-index:v1";
export const FLOW_CANVAS_SNAPSHOT_KEY_PREFIX = "flow:canvas:v1:";

/** The list a first `create` builds on when none is stored. */
export const EMPTY_CANVAS_INDEX: FlowCanvasIndex = {
  canvases: [],
  lastActiveId: null,
};

/** Where `rebuildList` keeps the text of a list it could not read; later backups add `:<time>` (`writeCanvasIndexBackup`). */
export const CANVAS_INDEX_BACKUP_KEY = "flow:canvas-index:v1:unreadable-backup";

/** Why a rebuild stopped: the person reads it after "The list could not be rebuilt:". */
export const LIST_BACKUP_STORAGE_FULL_MESSAGE =
  "this browser's storage is full, so the unreadable list could not be set aside. Nothing was changed.";
