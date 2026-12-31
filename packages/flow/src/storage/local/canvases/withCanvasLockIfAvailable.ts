import { CANVAS_LOCK_PREFIX } from "@/storage/constants";
import type { LockManagerLike } from "@/storage/types";

export type CanvasLockOutcome<T> = { ran: true; value: T } | { ran: false };

/**
 * Runs `task` while this tab holds the canvas's Web Lock
 * `flow:canvas:<id>`, asked for with `ifAvailable`: while another tab holds
 * the lock or waits for it, the task does not run. `name` replaces that
 * lock's name (the synced kind's `flow:canvas:<personId>:<id>`, sync spec
 * §7). Without a lock manager,
 * or when the request itself is refused, the task runs without the lock, as
 * a session then acts as if it held it (D13). An error from the task
 * propagates.
 */
export async function withCanvasLockIfAvailable<T>(
  locks: LockManagerLike | null,
  canvasId: string,
  task: () => Promise<T> | T,
  name = `${CANVAS_LOCK_PREFIX}${canvasId}`
): Promise<CanvasLockOutcome<T>> {
  if (locks === null) {
    return { ran: true, value: await task() };
  }

  let started = false;

  try {
    return await locks.request(
      name,
      { ifAvailable: true },
      async (lock): Promise<CanvasLockOutcome<T>> => {
        if (lock === null) {
          return { ran: false };
        }
        started = true;
        return { ran: true, value: await task() };
      }
    );
  } catch (error) {
    if (started) {
      throw error;
    }
    console.warn(
      `flow: the lock on canvas ${canvasId} was refused; going on without it`,
      error
    );
    return { ran: true, value: await task() };
  }
}
