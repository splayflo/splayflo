import type { LockManagerLike } from "@/storage/types";

/**
 * Runs `task` while this tab holds the Web Lock `name` exclusively, asked
 * for with `ifAvailable` (the device's sweeps, sync spec §11: a canvas is
 * touched only while no tab has it open, as owner or as a reader waiting in
 * line). Answers `{ ran: false }`, running nothing, while another tab holds
 * the lock or waits for it, without Web Locks (no tab can tell then who has
 * a canvas open), and when the browser refuses the request (logged): unlike
 * `withCanvasLockIfAvailable`, which goes on unlocked, a sweep leaves the
 * canvas for a later pass. The task's own error reaches the caller.
 */
export async function withWebLockIfFree<T>(
  locks: LockManagerLike | null,
  name: string,
  task: () => Promise<T>
): Promise<{ ran: true; value: T } | { ran: false }> {
  if (locks === null) {
    return { ran: false };
  }
  let started = false;
  try {
    return await locks.request(
      name,
      { ifAvailable: true },
      async (lock): Promise<{ ran: true; value: T } | { ran: false }> => {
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
      `flow: the ${name} lock was refused; what needs it waits for a later pass`,
      error
    );
    return { ran: false };
  }
}
