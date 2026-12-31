import type { DeviceRow, RowQueue } from "./types";

/**
 * Waits for the rows to commit. Rejects at once with the signal's reason
 * when it aborts, and with an error when the write queue reports a failing
 * batch (`idle()`, which also starts every queued batch now): a catch-up
 * never holds its lock on a queue that cannot commit. The rows stay queued
 * either way; nothing needs undoing.
 */
export function whenRowsCommitted(
  queue: Pick<RowQueue, "enqueueRows" | "idle">,
  rows: readonly DeviceRow[],
  signal: AbortSignal | undefined
): Promise<void> {
  const committed = queue.enqueueRows(rows);
  if (rows.length === 0) {
    return committed;
  }
  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (settle: () => void) => {
      if (!settled) {
        settled = true;
        signal?.removeEventListener("abort", onAbort);
        settle();
      }
    };
    const onAbort = () => finish(() => reject(signal?.reason));
    committed.then(
      () => finish(resolve),
      (error: unknown) => finish(() => reject(error))
    );
    queue.idle().then(({ failed }) => {
      if (failed) {
        finish(() =>
          reject(
            new Error(
              "flow: the device's write queue is failing; the exchange's rows stay queued"
            )
          )
        );
      }
    });
    if (signal?.aborted) {
      onAbort();
    } else {
      signal?.addEventListener("abort", onAbort, { once: true });
    }
  });
}
