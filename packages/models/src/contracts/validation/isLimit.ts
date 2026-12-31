import type { Limit } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
export function isLimit<T>(
  value: unknown,
  check: (item: unknown) => item is T
): value is Limit<T> {
  return (
    isClosedRecord(value, ["kind", "value"]) &&
    (value.kind === "known"
      ? check(value.value)
      : (value.kind === "unknown" || value.kind === "not-applicable") &&
        !Object.hasOwn(value, "value"))
  );
}
