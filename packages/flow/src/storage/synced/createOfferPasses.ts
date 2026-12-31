import type { OfferPasses, OfferPassResult } from "./types";

/**
 * The synced kind's offer passes, one at a time (sync spec §11, "Offering
 * files": after an adoption, daily, inside `account.pending()`): with none
 * running, `offer()` starts `run` at once and answers it; while one runs, it
 * answers the next pass, which starts once the running one has ended, and
 * every offer meanwhile shares that pass. A move adopts canvas after canvas,
 * and each commit asks for a pass: they never run side by side, and a pass
 * that read the database before an adoption committed is always followed by
 * one that reads after it.
 */
export function createOfferPasses(
  run: () => Promise<OfferPassResult>
): OfferPasses {
  let running: Promise<OfferPassResult> | null = null;
  let next: Promise<OfferPassResult> | null = null;

  const start = (): Promise<OfferPassResult> => {
    const pass = run();
    running = pass;
    const ended = () => {
      running = null;
    };
    pass.then(ended, ended);
    return pass;
  };

  const startNext = (): Promise<OfferPassResult> => {
    next = null;
    return start();
  };

  return {
    offer: () => {
      if (running === null) {
        return start();
      }
      next ??= running.then(startNext, startNext);
      return next;
    },
  };
}
