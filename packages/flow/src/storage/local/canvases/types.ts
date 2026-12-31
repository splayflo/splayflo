import type { FlowCanvasSnapshot } from "@/canvases/types";
import type {
  CanvasListEntry,
  FlowStorage,
  LoadedCanvas,
  LockManagerLike,
  Read,
} from "@/storage/types";

/**
 * Everything of `FlowStorage["canvases"]` except what the session registry and
 * the export read add. Its `list` and `load` answer a plain `Read`: the local
 * kind never answers `unknown` or `waiting`.
 */
export type LocalCanvases = Omit<
  FlowStorage["canvases"],
  | "lease"
  | "whenClosed"
  | "sessionStatus"
  | "openElsewhere"
  | "saveStatus"
  | "readForExport"
  | "list"
  | "load"
> & {
  list: () => Promise<Read<CanvasListEntry[]>>;
  load: (id: string) => Promise<Read<LoadedCanvas>>;
};

export type LocalCanvasesOptions = {
  localStorage: Storage;
  locks: LockManagerLike | null;
  /** Deletes every LLM and text-editor history record of the canvas. */
  deleteCanvasHistories: (canvasId: string) => Promise<void>;
  /**
   * True when a node of the snapshot holds a media job ledger entry; such a
   * canvas is not removed. Passed in so storage imports no node code.
   */
  hasMediaJobs: (snapshot: FlowCanvasSnapshot) => boolean;
  /** The clock a recovered canvas without a meta key is dated by. */
  now: () => number;
};
