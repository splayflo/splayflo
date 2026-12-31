import type { ImageConstraints } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isImageConstraintScope } from "./isImageConstraintScope";
export function isImageConstraints(value: unknown): value is ImageConstraints {
  return (
    isClosedRecord(value, ["provider", "host", "application"]) &&
    isImageConstraintScope(value.provider) &&
    isImageConstraintScope(value.application) &&
    (value.host === undefined || isImageConstraintScope(value.host))
  );
}
