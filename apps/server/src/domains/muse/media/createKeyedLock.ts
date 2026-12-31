import type { KeyedLock } from "./types";

/**
 * One task at a time per key, in the order asked: each task of a key starts
 * after the one before it settles, and tasks of other keys run alongside. An
 * in-process chain of promises, which is enough because the server is one
 * process and the CLI runs only with it stopped.
 */
export function createKeyedLock(): KeyedLock {
  const tails = new Map<string, Promise<void>>();
  return {
    run: async <T>(key: string, task: () => Promise<T>): Promise<T> => {
      const previous = tails.get(key);
      let finish: () => void = () => undefined;
      const finished = new Promise<void>((resolve) => {
        finish = resolve;
      });
      // Every tail resolves, never rejects: a task's error goes to its caller.
      const tail =
        previous === undefined ? finished : previous.then(() => finished);
      tails.set(key, tail);
      try {
        await previous;
        return await task();
      } finally {
        finish();
        if (tails.get(key) === tail) {
          tails.delete(key);
        }
      }
    },
  };
}
