import type { VideoConstraints } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isVideoConstraintScope } from "./isVideoConstraintScope";

export function isVideoConstraints(value: unknown): value is VideoConstraints {
  return (
    isClosedRecord(value, ["provider", "host", "application"]) &&
    isVideoConstraintScope(value.provider) &&
    isVideoConstraintScope(value.application) &&
    (value.host === undefined || isVideoConstraintScope(value.host))
  );
}
