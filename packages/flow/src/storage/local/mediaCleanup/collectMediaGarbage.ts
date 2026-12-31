import { MEDIA_GC_LOCK } from "@/storage/constants";
import type {
  CollectGarbageOptions,
  GarbageResult,
  LockManagerLike,
} from "@/storage/types";
import { errorText } from "@/utils/errorText";
import { MEDIA_GC_INTERVAL_MS, MEDIA_GRACE_MS } from "./constants";
import { readMediaCleanupLastRun } from "./readMediaCleanupLastRun";
import { writeMediaCleanupLastRun } from "./writeMediaCleanupLastRun";

/**
 * The schedule and the lock every kind's `media.collectGarbage` runs its
 * pass under (storage seam §7; sync spec §7 and §11). It runs `pass` when
 * the last run recorded under `lastRunKey` is at least
 * `MEDIA_GC_INTERVAL_MS` old, under `flow:media-gc` asked with
 * `ifAvailable`, so two tabs never run one at once. Each kind's pass has a
 * key of its own (the synced kind's, so an old build's daily run never
 * delays it), which the pass writes when it finishes. A last-run time in the
 * future counts as now and is written as now, so a clock that moved back
 * cannot hold the next pass off for good. Without a lock manager, or when
 * the request is refused, the pass runs with `mayDelete` false. `force` runs
 * a pass whether or not one is due and waits for `flow:media-gc`; `grace: 0`
 * hands the pass a grace of 0 (an unreferenced blob is deleted in this
 * pass), `MEDIA_GRACE_MS` otherwise.
 */
export async function collectMediaGarbage(input: {
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  options?: CollectGarbageOptions;
  lastRunKey: string;
  pass: (run: { mayDelete: boolean; grace: number }) => Promise<GarbageResult>;
}): Promise<GarbageResult> {
  const { localStorage, locks, now, options, lastRunKey, pass } = input;
  const force = options?.force === true;
  const grace = options?.grace ?? MEDIA_GRACE_MS;
  if (!force) {
    try {
      const time = now();
      const lastRun = readMediaCleanupLastRun(localStorage, lastRunKey);
      if (lastRun !== null && lastRun > time) {
        writeMediaCleanupLastRun(localStorage, time, lastRunKey);
        return { ran: false, reason: "not-due" };
      }
      if (lastRun !== null && time - lastRun < MEDIA_GC_INTERVAL_MS) {
        return { ran: false, reason: "not-due" };
      }
    } catch (error) {
      console.warn("flow: the media cleanup schedule could not be read", error);
      return { ran: false, reason: "stopped", detail: errorText(error) };
    }
  }

  if (locks === null) {
    return pass({ mayDelete: false, grace });
  }

  let started = false;
  try {
    return await locks.request(
      MEDIA_GC_LOCK,
      force ? {} : { ifAvailable: true },
      async (lock): Promise<GarbageResult> => {
        if (lock === null) {
          return { ran: false, reason: "running-elsewhere" };
        }
        started = true;
        return await pass({ mayDelete: true, grace });
      }
    );
  } catch (error) {
    if (started) {
      console.warn("flow: the media cleanup lock failed after the pass", error);
      return { ran: false, reason: "stopped", detail: errorText(error) };
    }
    console.warn(
      "flow: the media cleanup lock was refused; marking without deleting",
      error
    );
    return pass({ mayDelete: false, grace });
  }
}
