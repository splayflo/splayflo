import type { MediaStores } from "@/storage/local/media/types";
import type {
  CollectGarbageOptions,
  GarbageResult,
  LockManagerLike,
} from "@/storage/types";
import { collectMediaGarbage } from "./collectMediaGarbage";
import { MEDIA_GC_LAST_RUN_KEY } from "./constants";
import { runMediaCleanupPass } from "./runMediaCleanupPass";

/**
 * `media.collectGarbage` of the local kind. Runs a pass when this device's
 * last one is at least `MEDIA_GC_INTERVAL_MS` old, under `flow:media-gc`
 * asked with `ifAvailable`, so two tabs never run one at once. A last-run
 * time in the future counts as now and is written as now, so a clock that
 * moved back cannot hold the next pass off for good. Without a lock manager,
 * or when the request is refused, the pass runs without deleting. `force`
 * runs a pass whether or not one is due and waits for `flow:media-gc`;
 * `grace: 0` deletes an unreferenced blob in this pass (sync spec §7). The
 * schedule and the lock are `collectMediaGarbage`'s, under
 * `MEDIA_GC_LAST_RUN_KEY`.
 */
export function collectLocalMediaGarbage(input: {
  stores: MediaStores;
  localStorage: Storage;
  locks: LockManagerLike | null;
  now: () => number;
  options?: CollectGarbageOptions;
}): Promise<GarbageResult> {
  const { stores, localStorage, locks, now } = input;
  return collectMediaGarbage({
    localStorage,
    locks,
    now,
    options: input.options,
    lastRunKey: MEDIA_GC_LAST_RUN_KEY,
    pass: ({ mayDelete, grace }) =>
      runMediaCleanupPass({
        stores,
        localStorage,
        locks,
        now,
        mayDelete,
        grace,
      }),
  });
}
