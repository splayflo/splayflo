import type { ConversationPolicy } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";

export function isConversationPolicy(
  value: unknown
): value is ConversationPolicy {
  if (!(isClosedRecord(value, ["version", "caching"]) && value.version === 1)) {
    return false;
  }
  const caching = value.caching;
  if (isClosedRecord(caching, ["kind"]) && caching.kind === "implicit") {
    return true;
  }
  return (
    isClosedRecord(caching, ["kind", "ttl"]) &&
    caching.kind === "explicit" &&
    caching.ttl === "1h"
  );
}
