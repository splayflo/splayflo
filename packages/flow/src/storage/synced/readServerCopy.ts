import { parseSyncMessage, syncStep1Message } from "@splayflo/sync";
import * as Y from "yjs";
import { SyncRemoteError } from "@/storage/errors";
import type { SyncRequestQueue } from "./types";

/**
 * The server's whole copy of one document (sync spec §8): one exchange of
 * `docId` with an empty state vector, at normal priority, whose SyncStep2 is
 * answered as its own bytes (an empty one for a document the server never
 * stored, or emptied), or `deleted`. Nothing is written, and the server's
 * SyncStep1 is not answered. An answer holding no readable SyncStep2 (a
 * refusal holds none) rejects as a failed request; a rejected request
 * rejects with its error. `probeSyncCanvas` reads a canvas through it; the
 * device's rebuild of an unreadable document writes what it answers.
 */
export async function readServerCopy(
  requests: SyncRequestQueue,
  docId: string,
  signal?: AbortSignal
): Promise<Uint8Array | "deleted"> {
  const [reply] = await requests.send(
    [{ docId, message: syncStep1Message(new Y.Doc()) }],
    { priority: "normal" },
    signal
  );
  if (reply?.status === "deleted") {
    return "deleted";
  }
  for (const message of reply?.replies ?? []) {
    let parsed: ReturnType<typeof parseSyncMessage>;
    try {
      parsed = parseSyncMessage(message);
    } catch (error) {
      throw new SyncRemoteError(
        "failed",
        `the server's copy of ${docId} could not be read: ${error instanceof Error ? error.message : String(error)}`
      );
    }
    if (parsed.type === "update") {
      return parsed.update.slice();
    }
  }
  throw new SyncRemoteError(
    "failed",
    `the server answered the read of ${docId} ${reply?.status ?? "nothing"}, with no SyncStep2`
  );
}
