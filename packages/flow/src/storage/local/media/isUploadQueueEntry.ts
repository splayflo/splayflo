import { isRecord } from "@/utils/isRecord";
import type { UploadQueueEntry } from "./types";

/** A stored value with every field of a queue entry; anything else is junk a pass skips. */
export function isUploadQueueEntry(value: unknown): value is UploadQueueEntry {
  return (
    isRecord(value) &&
    typeof value.entryId === "string" &&
    typeof value.personId === "string" &&
    typeof value.hash === "string" &&
    typeof value.queuedAt === "number" &&
    typeof value.failures === "number" &&
    typeof value.retryAt === "number" &&
    typeof value.parked === "boolean"
  );
}
