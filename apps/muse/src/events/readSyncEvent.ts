import { isRecord, type SyncStreamEvent } from "@splayflo/flow";
import {
  isGenerationId,
  readGenerationCapability,
} from "@/components/Flow/generation/generationResourceReplies";
import { decodeBase64 } from "./decodeBase64";
import type { ServerSentEvent } from "./readServerSentEvents";
import type { MuseSyncOpen } from "./types";

function readData(data: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(data);
    return isRecord(value) ? value : null;
  } catch {
    return null;
  }
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value !== "";
}

/** A seq the server numbers: a whole number from zero. */
function isSeq(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

/**
 * The sync event a stream event carries (sync spec §4, the server's
 * `encodeOpenEvent` and `encodeSyncEvent`): `open` with the world and store
 * id, `update` with its bytes decoded from base64, and `changed`, `deleted`
 * and `removed` with the document id and seq. Null for an event that is no
 * sync event (a job ring, a name this build does not know); "malformed" for
 * a sync event whose data does not read.
 */
export function readSyncEvent(
  event: ServerSentEvent
):
  | Exclude<SyncStreamEvent, { type: "open" }>
  | MuseSyncOpen
  | "malformed"
  | null {
  const { event: name } = event;
  if (
    name !== "open" &&
    name !== "update" &&
    name !== "changed" &&
    name !== "deleted" &&
    name !== "removed"
  ) {
    return null;
  }
  const data = readData(event.data);
  if (data === null) {
    return "malformed";
  }
  if (name === "open") {
    const { world, storeId } = data;
    if (!(nonEmptyString(world) && nonEmptyString(storeId))) {
      return "malformed";
    }
    const open = { type: "open", world, storeId } satisfies MuseSyncOpen;
    if (!("generation" in data)) {
      return open;
    }
    const generation = isGenerationId(storeId)
      ? readGenerationCapability(data.generation)
      : undefined;
    return generation === undefined
      ? { ...open, unsupportedGeneration: true }
      : { ...open, generation };
  }
  const { docId, seq } = data;
  if (!(nonEmptyString(docId) && isSeq(seq))) {
    return "malformed";
  }
  if (name !== "update") {
    return { type: name, docId, seq };
  }
  const update =
    typeof data.update === "string" ? decodeBase64(data.update) : null;
  return update === null ? "malformed" : { type: "update", docId, seq, update };
}
