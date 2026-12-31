import type { ReadableAtom } from "nanostores";
import type { RelistAfterPass, SyncStatus } from "./types";

/** True once `caughtUp` reads true, false once `signal` aborts first. */
function caughtUpUnlessAborted(
  $status: ReadableAtom<SyncStatus>,
  signal: AbortSignal
): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve(false);
      return;
    }
    if ($status.get().caughtUp) {
      resolve(true);
      return;
    }
    let stopListening: () => void = () => undefined;
    const done = (answer: boolean) => {
      stopListening();
      signal.removeEventListener("abort", onAbort);
      resolve(answer);
    };
    const onAbort = () => done(false);
    stopListening = $status.listen((status) => {
      if (status.caughtUp) {
        done(true);
      }
    });
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

/**
 * The cleanup pass's recovered canvases (sync spec §11, "once caught up"),
 * run on their own after a pass that ran, once that pass has let go of
 * `flow:media-gc`: `afterPass()` waits until `$status` reads `caughtUp` (a
 * pass may fire before the stream has caught up), holding no lock while it
 * waits, then runs `relist`. One at a time: a pass while a relist waits or
 * runs starts no second one and answers that one. `signal` (the storage's
 * close, its tab's stop) ends a wait without a relist, and no relist starts
 * after it. A relist that rejects is logged. `afterPass()` resolves once its
 * relist ended or the wait was aborted, and never rejects; the storage does
 * not wait for it.
 */
export function createRelistAfterPass(input: {
  $status: ReadableAtom<SyncStatus>;
  signal: AbortSignal;
  relist: () => Promise<number>;
}): RelistAfterPass {
  let running: Promise<void> | null = null;

  const run = async (): Promise<void> => {
    if (!(await caughtUpUnlessAborted(input.$status, input.signal))) {
      return;
    }
    try {
      await input.relist();
    } catch (error) {
      console.warn(
        "flow: relisting lost canvases failed; the next cleanup pass tries again",
        error
      );
    }
  };

  return {
    afterPass: () => {
      if (running === null) {
        const started = run().finally(() => {
          if (running === started) {
            running = null;
          }
        });
        running = started;
      }
      return running;
    },
  };
}
