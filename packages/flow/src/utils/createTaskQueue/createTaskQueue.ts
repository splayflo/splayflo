/**
 * Runs at most `limit` tasks at once, in submission order.
 *
 * Storage and naming both fan out one task per imported file, and neither wants
 * twenty of them in flight: decoding competes with the canvas for the main
 * thread, and naming competes for money.
 *
 * A rejected task releases its slot like any other — a queue that wedges on the
 * first failure would strand the rest of an import behind one corrupt file.
 */
export function createTaskQueue(limit: number): {
  run: <T>(task: () => Promise<T>) => Promise<T>;
} {
  let active = 0;
  const waiting: (() => void)[] = [];

  const release = () => {
    active -= 1;
    waiting.shift()?.();
  };

  const acquire = async (): Promise<void> => {
    if (active < limit) {
      active += 1;
      return;
    }
    await new Promise<void>((resolve) => {
      waiting.push(() => {
        active += 1;
        resolve();
      });
    });
  };

  return {
    run: async <T>(task: () => Promise<T>): Promise<T> => {
      await acquire();
      try {
        return await task();
      } finally {
        release();
      }
    },
  };
}
