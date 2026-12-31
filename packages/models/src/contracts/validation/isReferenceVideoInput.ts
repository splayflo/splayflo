import type { ReferenceVideoInput } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isPositiveInteger } from "./isPositiveInteger";

export function isReferenceVideoInput(
  value: unknown
): value is ReferenceVideoInput {
  return (
    isClosedRecord(value, ["datatype", "shape", "minCount", "maxCount"]) &&
    value.datatype === "video" &&
    value.shape === "ordered-array" &&
    value.minCount === 0 &&
    isClosedRecord(value.maxCount, ["kind", "value"]) &&
    value.maxCount.kind === "known" &&
    isPositiveInteger(value.maxCount.value)
  );
}
