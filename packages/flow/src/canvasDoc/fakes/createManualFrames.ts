import type { FrameScheduler } from "../types";

/** A frame clock the test advances: `tick` runs the frame callbacks queued so far. */
export function createManualFrames(): {
  requestFrame: FrameScheduler;
  tick: () => void;
  pending: () => boolean;
} {
  let callbacks: (() => void)[] = [];
  return {
    requestFrame: (run) => {
      callbacks.push(run);
      return () => {
        callbacks = callbacks.filter((callback) => callback !== run);
      };
    },
    tick: () => {
      const due = callbacks;
      callbacks = [];
      for (const run of due) {
        run();
      }
    },
    pending: () => callbacks.length > 0,
  };
}
