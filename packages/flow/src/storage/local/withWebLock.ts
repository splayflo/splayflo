import type { LockManagerLike } from "@/storage/types";

/**
 * Runs `task` under the exclusive Web Lock `name`: `flow:canvas-index` for a
 * canvas-list write, so two tabs never lose each other's change, and
 * `flow:media` for a blob store or delete, so a put never races a cleanup
 * pass. Without a lock manager, or when the request itself is refused, it
 * runs the task without the lock: the write must still happen, and a cleanup
 * pass then deletes nothing (storage seam §1). An error from the task
 * propagates, and the task never runs twice.
 */
export async function withWebLock<T>(
  locks: LockManagerLike | null,
  name: string,
  task: () => Promise<T> | T
): Promise<T> {
  if (locks === null) {
    return await task();
  }

  let started = false;

  try {
    return await locks.request(name, {}, () => {
      started = true;
      return task();
    });
  } catch (error) {
    if (started) {
      throw error;
    }
    console.warn(
      `flow: the ${name} lock was refused; running without it`,
      error
    );
    return await task();
  }
}
