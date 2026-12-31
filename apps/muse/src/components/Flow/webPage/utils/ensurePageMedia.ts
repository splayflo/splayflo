import type { MediaRemote } from "@splayflo/flow";
import type { EnsurePageMediaResult } from "@/components/Flow/webPage/types";

/**
 * Makes sure the server holds each file a page names. It asks which the
 * server lacks; each one it lacks is read from this device, stored again
 * with no `deviceOnly` (a picture a device drew for itself then uploads too,
 * as Compose's pull stores one), and uploaded now. Never rejects.
 */
export async function ensurePageMedia(
  hashes: readonly string[],
  deps: {
    get: (hash: string) => Promise<Blob | undefined>;
    put: (blob: Blob) => Promise<string>;
    remote: Pick<MediaRemote, "missing" | "upload">;
  },
  signal?: AbortSignal
): Promise<EnsurePageMediaResult> {
  const requestSignal = signal ?? new AbortController().signal;
  try {
    const missing = await deps.remote.missing(hashes, requestSignal);
    for (const hash of missing) {
      const blob = await deps.get(hash);
      if (blob === undefined) {
        return "not-on-device";
      }
      await deps.put(blob);
      const outcome = await deps.remote.upload(hash, blob, requestSignal);
      if (outcome === "refused") {
        return "refused";
      }
    }
    return "ok";
  } catch (error) {
    console.warn("muse: a page's files could not reach the server:", error);
    return "failed";
  }
}
