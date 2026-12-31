import { MEDIA_UPLOAD_ENTRY_RETRY_MS } from "./constants";

/** How long a file waits after its `failures`-th failed upload: 1 minute, doubled per earlier failure. */
export function entryRetryWait(failures: number): number {
  return MEDIA_UPLOAD_ENTRY_RETRY_MS * 2 ** (failures - 1);
}
