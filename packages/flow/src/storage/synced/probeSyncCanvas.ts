import { canvasDocId } from "@splayflo/sync";
import { readServerCopy } from "./readServerCopy";
import type { SyncRequestQueue } from "./types";

/**
 * Whether the server holds a canvas (sync spec §8, `probeCanvas`): one
 * exchange of `canvas:<id>` with an empty state vector, whose answer is
 * discarded (`readServerCopy`: nothing is written, and the server's
 * SyncStep1 is not answered). An empty SyncStep2 is `absent` (a document the
 * server never stored, or one emptied), any other `present`; `deleted` is
 * `deleted`. An answer holding no readable SyncStep2 (a refusal holds none)
 * is a failed request.
 */
export async function probeSyncCanvas(
  requests: SyncRequestQueue,
  canvasId: string,
  signal?: AbortSignal
): Promise<"absent" | "present" | "deleted"> {
  const copy = await readServerCopy(requests, canvasDocId(canvasId), signal);
  if (copy === "deleted") {
    return "deleted";
  }
  const empty = copy.length === 2 && copy[0] === 0 && copy[1] === 0;
  return empty ? "absent" : "present";
}
