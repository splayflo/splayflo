import { logEvent } from "@/core/logEvent";
import { getErrorMessage } from "@/utils/getErrorMessage";
import type { UsageStore } from "./createUsageStore";
import type { UsageRecordInput } from "./types";

/**
 * Writes a route's usage record. A failed write is logged, never thrown: the
 * host has already answered, and the caller's answer must not turn into an
 * error, or a second record, because the bookkeeping failed.
 */
export function writeUsageRecord(
  store: UsageStore,
  input: UsageRecordInput
): void {
  try {
    store.record(input);
  } catch (cause) {
    logEvent("ERROR", `usage record failed ${input.kind} ${input.model}`, {
      personId: input.personId,
      status: input.status,
      error: getErrorMessage(cause),
    });
  }
}
