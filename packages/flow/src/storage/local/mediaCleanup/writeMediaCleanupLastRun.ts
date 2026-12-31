import { MEDIA_GC_LAST_RUN_KEY } from "./constants";

/** Records a finished pass under the pass's own last-run key (`MEDIA_GC_LAST_RUN_KEY` by default). Throws when storage refuses the write. */
export function writeMediaCleanupLastRun(
  storage: Storage,
  time: number,
  key: string = MEDIA_GC_LAST_RUN_KEY
): void {
  storage.setItem(key, String(time));
}
