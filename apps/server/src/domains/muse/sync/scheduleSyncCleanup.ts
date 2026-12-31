import { SYNC_CLEANUP_STOP_WAIT_MS } from "./constants";

/**
 * Run once at startup so frequent restarts cannot postpone cleanup forever.
 * Skip a tick while a pass is running. Stopping clears the timer and lets
 * the active pass finish its current batch, up to SYNC_CLEANUP_STOP_WAIT_MS.
 */
export function scheduleSyncCleanup(deps: {
  run: (stopped: () => boolean) => Promise<unknown>;
  intervalMs: number;
  onError: (cause: unknown) => void;
}): () => Promise<void> {
  let stopped = false;
  let running: Promise<void> | null = null;
  const isStopped = (): boolean => stopped;
  const tick = (): void => {
    if (running !== null) {
      return;
    }
    running = deps
      .run(isStopped)
      .then(() => undefined, deps.onError)
      .finally(() => {
        running = null;
      });
  };
  tick();
  const timer = setInterval(tick, deps.intervalMs);
  timer.unref();
  return () => {
    stopped = true;
    clearInterval(timer);
    const pass = running;
    if (pass === null) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const bound = setTimeout(resolve, SYNC_CLEANUP_STOP_WAIT_MS);
      pass.finally(() => {
        clearTimeout(bound);
        resolve();
      });
    });
  };
}
