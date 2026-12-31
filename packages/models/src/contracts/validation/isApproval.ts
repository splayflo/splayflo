import type { Approval } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isContractDate } from "./isContractDate";
export function isApproval(value: unknown): value is Approval {
  if (
    !isClosedRecord(value, ["state", "reason", "reviewedOn"]) ||
    (value.reviewedOn !== undefined && !isContractDate(value.reviewedOn))
  ) {
    return false;
  }
  return value.state === "approved"
    ? isContractDate(value.reviewedOn) &&
        (value.reason === undefined ||
          (typeof value.reason === "string" && value.reason.trim().length > 0))
    : ["candidate", "needs-review", "retired"].includes(String(value.state)) &&
        typeof value.reason === "string" &&
        value.reason.trim().length > 0;
}
