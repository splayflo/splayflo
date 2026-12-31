import type { SyncHandle } from "@splayflo/flow";

/**
 * While "Waiting for this canvas…" shows, the moments the canvas may have
 * arrived (sync spec §12, "The routes"): every change of the list, the wait
 * for this canvas answering `current`, and the catch-up turning `caughtUp`
 * true. Each calls `check` (the route's loader again). Answers what stops
 * the watch; nothing calls `check` after it.
 */
export function watchCanvasArrival(
  sync: Pick<SyncHandle, "$status" | "onListChange" | "whenCanvasCurrent">,
  canvasId: string,
  check: () => void
): () => void {
  let watching = true;
  const stopList = sync.onListChange(check);
  let caughtUp = sync.$status.get().caughtUp;
  const stopStatus = sync.$status.listen((status) => {
    const arrived = status.caughtUp && !caughtUp;
    caughtUp = status.caughtUp;
    if (arrived) {
      check();
    }
  });
  sync.whenCanvasCurrent(canvasId).then(
    (answer) => {
      if (watching && answer === "current") {
        check();
      }
    },
    (error: unknown) => {
      console.warn("muse: waiting for the canvas failed", canvasId, error);
    }
  );
  return () => {
    watching = false;
    stopList();
    stopStatus();
  };
}
