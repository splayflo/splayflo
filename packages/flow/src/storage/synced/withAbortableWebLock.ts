import type { LockManagerLike } from "@/storage/types";

/**
 * Runs `task` under the exclusive Web Lock `name`, waiting in line for it
 * with `signal` (the catch-up's `flow:sync-catchup:<personId>`, sync spec
 * §8, which a second tab waits for and `close()` must be able to stop
 * waiting for). An abort, before or while it waits, rejects with the
 * signal's reason and the task never runs. Without a lock manager, or when
 * the request itself is refused, the task runs unlocked, logged, as
 * `withWebLock` does. The task's error reaches the caller, and the task never
 * runs twice.
 */
export async function withAbortableWebLock<T>(
  locks: LockManagerLike | null,
  name: string,
  signal: AbortSignal,
  task: () => Promise<T> | T
): Promise<T> {
  signal.throwIfAborted();
  if (locks === null) {
    return await task();
  }
  let started = false;
  try {
    return await locks.request(name, { signal }, () => {
      started = true;
      return task();
    });
  } catch (error) {
    if (started || signal.aborted) {
      throw error;
    }
    console.warn(
      `flow: the ${name} lock was refused; running without it`,
      error
    );
    return await task();
  }
}
