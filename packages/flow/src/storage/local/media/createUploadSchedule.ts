import type { StorageTimers, UploadPassResult } from "@/storage/types";
import {
  MEDIA_UPLOAD_AFTER_PUT_MS,
  MEDIA_UPLOAD_RETRY_MAX_MS,
  MEDIA_UPLOAD_RETRY_MS,
} from "./constants";
import type { UploadSchedule } from "./types";

/** What a pass that threw counts as: ended early, nothing done. */
const THREW: UploadPassResult = {
  ran: true,
  sent: 0,
  alreadyHeld: 0,
  refused: 0,
  gone: 0,
  failed: 0,
  parked: 0,
  stopped: true,
  nextRetryAt: null,
};

/**
 * One tab's upload schedule: one pass at a time and one timer. After a pass,
 * the first row that applies decides the timer:
 * 1. a pass is owed (a `put` or `sendQueued` came during it): 2 s;
 * 2. it ended `stopped`, threw, or could not run (`running-elsewhere`,
 *    `signed-out`, `offline`): the retry wait, 5 s doubled per such pass in a
 *    row, at most 5 minutes;
 * 3. it ended cleanly with `nextRetryAt`: then, and the doubling starts over;
 * 4. it ended cleanly with nothing waiting: no timer, and the doubling starts
 *    over.
 * A `put` replaces any timer with one at 2 s, except a retry wait, which it
 * leaves alone: a new file never waits for an older file's retry, and a
 * failing server is not asked again sooner.
 */
export function createUploadSchedule(input: {
  timers: StorageTimers;
  now: () => number;
  runPass: () => Promise<UploadPassResult>;
}): UploadSchedule {
  let running: Promise<UploadPassResult> | null = null;
  let owed = false;
  let timer: { cancel: () => void; retryWait: boolean } | null = null;
  let retriesInARow = 0;

  const cancelTimer = () => {
    timer?.cancel();
    timer = null;
  };

  const setTimer = (ms: number, retryWait: boolean) => {
    cancelTimer();
    timer = {
      cancel: input.timers.start(() => {
        timer = null;
        start();
      }, ms),
      retryWait,
    };
  };

  const afterPass = (result: UploadPassResult) => {
    running = null;
    if (owed) {
      owed = false;
      setTimer(MEDIA_UPLOAD_AFTER_PUT_MS, false);
      return;
    }
    if (result.ran ? result.stopped : result.reason !== "no-remote") {
      setTimer(
        Math.min(
          MEDIA_UPLOAD_RETRY_MS * 2 ** retriesInARow,
          MEDIA_UPLOAD_RETRY_MAX_MS
        ),
        true
      );
      retriesInARow += 1;
      return;
    }
    retriesInARow = 0;
    if (result.ran && result.nextRetryAt !== null) {
      setTimer(Math.max(0, result.nextRetryAt - input.now()), false);
    }
  };

  const start = (): Promise<UploadPassResult> => {
    // `running` is set before the pass starts, and cleared once it ends,
    // however it ends: a pass that throws still frees the schedule.
    const pass = Promise.resolve()
      .then(input.runPass)
      .catch((error: unknown): UploadPassResult => {
        console.warn(
          "flow: the media upload pass threw; it runs again later",
          error
        );
        return THREW;
      })
      .then((result) => {
        afterPass(result);
        return result;
      });
    running = pass;
    return pass;
  };

  return {
    notePut: () => {
      if (running !== null) {
        owed = true;
        return;
      }
      if (timer?.retryWait === true) {
        return;
      }
      setTimer(MEDIA_UPLOAD_AFTER_PUT_MS, false);
    },
    sendQueued: (options) => {
      if (options?.fresh === true) {
        retriesInARow = 0;
      }
      if (running !== null) {
        owed = true;
        return running;
      }
      cancelTimer();
      return start();
    },
  };
}
