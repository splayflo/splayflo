import type { SyncedFlowStorage } from "@splayflo/flow";

/** What the watch reads of the storage: its deletions, its list changes, and the list as this tab holds it. */
export type DeletionWatchStorage = {
  sync: Pick<SyncedFlowStorage["sync"], "onCanvasDeleted" | "onListChange">;
  canvases: Pick<SyncedFlowStorage["canvases"], "rebuildList">;
};

/**
 * The deleted close's two moments for the canvas a route shows (sync spec
 * §12, "A canvas deleted on another device or tab"). When `onCanvasDeleted`
 * names it (flow fires it once per tab, from any of the three ways a
 * deletion arrives, and never for a canvas this tab removed itself),
 * `deleted()` runs at once; `unlisted()` runs once this tab's list no longer
 * names it, read then (`rebuildList()`: the list as the tab holds it, with
 * no wait) and again at every `onListChange`. The list's own update can
 * reach the tab a batch after the deletion (a stream update is a row
 * first, §8), and `/flow` opens a canvas from that list. A deletion of
 * another canvas does nothing. Answers what stops the watch; nothing is
 * called after it.
 */
export function watchCanvasDeleted(
  storage: DeletionWatchStorage,
  canvasId: string,
  on: { deleted: () => void; unlisted: () => void }
): () => void {
  let watching = true;
  let stopList: () => void = () => undefined;
  const check = () => {
    storage.canvases.rebuildList().then(
      (entries) => {
        if (watching && entries.every(({ id }) => id !== canvasId)) {
          watching = false;
          stopList();
          on.unlisted();
        }
      },
      (error: unknown) => {
        console.warn(
          "muse: the canvas list could not be read after a deletion",
          canvasId,
          error
        );
      }
    );
  };
  const stopDeleted = storage.sync.onCanvasDeleted((deletedId) => {
    if (!watching || deletedId !== canvasId) {
      return;
    }
    on.deleted();
    stopList();
    stopList = storage.sync.onListChange(check);
    check();
  });
  return () => {
    watching = false;
    stopDeleted();
    stopList();
  };
}
