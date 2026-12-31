import type { RecordQueue } from "@/storage/types";

/**
 * A queue per key. A task starts only after every earlier task under its key
 * has settled, whether it resolved or rejected, so a failed write never blocks
 * the next one. Tasks under different keys do not wait for each other.
 */
export function createRecordQueue(): RecordQueue {
  /** The settled-signal of the last task queued under each key. */
  const tails = new Map<string, Promise<void>>();
  /** The settled-signal of every task not yet settled. */
  const pending = new Set<Promise<void>>();
  /**
   * One list per `idle` call still waiting. A write that fails is added to
   * every one of them as it settles, so a write queued and failed during a
   * wait is reported even though it has left `pending` by the next check.
   */
  const waitingIdles = new Set<unknown[]>();

  const run = <T>(
    key: string,
    task: () => Promise<T>,
    options?: { write?: boolean }
  ): Promise<T> => {
    const previous = tails.get(key) ?? Promise.resolve();
    const result = previous.then(() => task());
    const settled = result.then(
      () => undefined,
      (error: unknown) => {
        if (options?.write === true) {
          for (const errors of waitingIdles) {
            errors.push(error);
          }
        }
      }
    );
    tails.set(key, settled);
    pending.add(settled);
    settled.then(() => {
      pending.delete(settled);
      if (tails.get(key) === settled) {
        tails.delete(key);
      }
    });
    return result;
  };

  const idle = async (): Promise<{ errors: unknown[] }> => {
    const errors: unknown[] = [];
    waitingIdles.add(errors);
    try {
      while (pending.size > 0) {
        await Promise.all(pending);
      }
    } finally {
      waitingIdles.delete(errors);
    }
    return { errors };
  };

  return { run, idle };
}
