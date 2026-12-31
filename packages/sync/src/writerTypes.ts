import type * as Y from "yjs";

/** What a server writer may do, inside the request's transaction (`createSyncCore`). */
export type WriterContext = {
  personId: string;
  /**
   * Runs `write` as one Yjs transaction with `SERVER_ORIGIN`; whatever it
   * integrated is stored and becomes an `update` event. A write that changes
   * nothing stores nothing.
   */
  serverWrite: (docId: string, doc: Y.Doc, write: () => void) => void;
  /** Marks the canvas and every history of it deleted; with `removeListEntry`, also takes its entry out of the list. */
  deleteCanvas: (
    canvasId: string,
    options: { removeListEntry: boolean }
  ) => void;
  isDeleted: (docId: string) => boolean;
};

/** `Transaction.changed`: the keys each type's own entries changed in one transaction, by type. */
export type ChangedKeys = ReadonlyMap<unknown, ReadonlySet<string | null>>;
