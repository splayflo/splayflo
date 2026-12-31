/**
 * Clean up expired jobs at startup and every intervalMs. The first pass
 * covers restarts between ticks. Call the returned function to stop.
 */
export function scheduleVideoJobCleanup(deps: {
  collect: () => Promise<unknown>;
  intervalMs: number;
  onError: (cause: unknown) => void;
}): () => void {
  const run = () => {
    deps.collect().catch(deps.onError);
  };
  run();
  const timer = setInterval(run, deps.intervalMs);
  timer.unref();
  return () => {
    clearInterval(timer);
  };
}
