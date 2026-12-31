import {
  CANVAS_DELETED_KEY,
  CANVAS_META,
  canvasDocId,
  loadDoc,
  updateMessage,
} from "@splayflo/sync";
import { promisifyRequest } from "idb-keyval";
import * as Y from "yjs";
import { SYNC_DELETED_STORE } from "./constants";
import type { ExchangeDocsDeps } from "./types";

/**
 * A reset's deletion flags (sync spec §8, catch-up step 3.1): for every
 * canvas in the `deleted` store, an update setting its `deleted` flag, built
 * on an empty canvas document (the root map merges with whatever the server
 * holds), so a server restored from a backup learns those deletions again.
 * They go in one send, within the request limits, and are not rows (row 29's
 * exception: nothing is acked). Answers once every flag is answered: a
 * `deleted` answer goes to the deletion handler, a refusal is logged (no
 * row stays behind it), and a failed request rejects.
 */
export async function pushDeletionFlags(
  deps: Pick<ExchangeDocsDeps, "db" | "requests" | "onDeleted">,
  signal: AbortSignal
): Promise<void> {
  const keys = await promisifyRequest(
    deps.db
      .transaction(SYNC_DELETED_STORE)
      .objectStore(SYNC_DELETED_STORE)
      .getAllKeys()
  );
  const canvasIds = keys.filter((key) => typeof key === "string");
  if (canvasIds.length === 0) {
    return;
  }
  const flag = loadDoc("canvas", []);
  flag.getMap(CANVAS_META).set(CANVAS_DELETED_KEY, true);
  const message = updateMessage(Y.encodeStateAsUpdate(flag));
  const replies = await deps.requests.send(
    canvasIds.map((canvasId) => ({ docId: canvasDocId(canvasId), message })),
    { priority: "normal" },
    signal
  );
  for (const { docId, status } of replies) {
    if (status === "deleted") {
      await deps.onDeleted(docId);
    } else if (status === "refused") {
      console.warn(`flow: the server refused the deletion flag of ${docId}`);
    }
  }
}
