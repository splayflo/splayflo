import { scheduleVideoJobCleanup } from "./scheduleVideoJobCleanup";

/**
 * Boot's job upkeep. The usage sweep runs first, so a row the cleanup deletes
 * (7 days after it settles) has its record before it goes. Then the cleanup
 * runs at once and on its own interval, and the sweep every
 * `sweepIntervalMs`. Returns a function that stops both.
 */
export function startJobUpkeep(deps: {
  sweepUsage: () => void;
  collect: () => Promise<unknown>;
  sweepIntervalMs: number;
  cleanupIntervalMs: number;
  onError: (task: "usage sweep" | "cleanup", cause: unknown) => void;
}): () => void {
  const sweep = (): void => {
    try {
      deps.sweepUsage();
    } catch (cause) {
      deps.onError("usage sweep", cause);
    }
  };
  sweep();
  const stopCleanup = scheduleVideoJobCleanup({
    collect: deps.collect,
    intervalMs: deps.cleanupIntervalMs,
    onError: (cause) => {
      deps.onError("cleanup", cause);
    },
  });
  const sweepTimer = setInterval(sweep, deps.sweepIntervalMs);
  sweepTimer.unref();
  return () => {
    clearInterval(sweepTimer);
    stopCleanup();
  };
}
