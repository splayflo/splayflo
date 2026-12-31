/** A counting semaphore: `take` resolves with a release once a slot is free. */
export function createSlots(size: number): {
  take(signal: AbortSignal): Promise<() => void>;
} {
  let free = size;
  const queue: (() => void)[] = [];

  const release = (): void => {
    const next = queue.shift();
    if (next === undefined) {
      free += 1;
      return;
    }
    next();
  };

  const once = (): (() => void) => {
    let done = false;
    return () => {
      if (!done) {
        done = true;
        release();
      }
    };
  };

  return {
    take(signal) {
      if (signal.aborted) {
        return Promise.reject(new Error("aborted"));
      }
      if (free > 0) {
        free -= 1;
        return Promise.resolve(once());
      }
      return new Promise((resolve, reject) => {
        const turn = () => {
          signal.removeEventListener("abort", onAbort);
          resolve(once());
        };
        const onAbort = () => {
          const index = queue.indexOf(turn);
          if (index >= 0) {
            queue.splice(index, 1);
          }
          reject(new Error("aborted"));
        };
        queue.push(turn);
        signal.addEventListener("abort", onAbort, { once: true });
      });
    },
  };
}
