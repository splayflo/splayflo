import { isRecord } from "@/utils/isRecord";
import type { DocCounters } from "./types";

function isCount(value: unknown): boolean {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

/** A value of the `docs` store: three nonnegative counts and an optional owed-copy receipt. */
export function isDocCounters(value: unknown): value is DocCounters {
  return (
    isRecord(value) &&
    isCount(value.rowCount) &&
    isCount(value.unsent) &&
    isCount(value.held) &&
    (value.owedAcknowledged === undefined || value.owedAcknowledged === true)
  );
}
