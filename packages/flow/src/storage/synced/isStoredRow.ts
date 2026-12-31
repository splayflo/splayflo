import { isRecord } from "@/utils/isRecord";
import type { StoredRow } from "./types";

/**
 * A value of the `rows` store: the update's bytes, whether the server stored
 * it and, optionally, a `since` that is a finite number from 0.
 */
export function isStoredRow(value: unknown): value is StoredRow {
  return (
    isRecord(value) &&
    value.bytes instanceof Uint8Array &&
    typeof value.acked === "boolean" &&
    (value.sharedOrigin === undefined ||
      value.sharedOrigin === "native" ||
      value.sharedOrigin === "new_canvas" ||
      value.sharedOrigin === "new_adoption") &&
    (value.since === undefined ||
      (typeof value.since === "number" &&
        Number.isFinite(value.since) &&
        value.since >= 0))
  );
}
