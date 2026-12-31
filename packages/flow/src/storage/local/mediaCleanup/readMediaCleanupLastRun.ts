import { MEDIA_GC_LAST_RUN_KEY } from "./constants";

/**
 * When this device last finished a cleanup pass; null when never, or when
 * the stored value is junk. `key` is the pass's own last-run key: the local
 * kind's `MEDIA_GC_LAST_RUN_KEY` by default, the synced kind's its own (sync
 * spec §11).
 */
export function readMediaCleanupLastRun(
  storage: Storage,
  key: string = MEDIA_GC_LAST_RUN_KEY
): number | null {
  const text = storage.getItem(key);
  if (text === null || text.trim() === "") {
    return null;
  }
  const time = Number(text);
  return Number.isFinite(time) ? time : null;
}
