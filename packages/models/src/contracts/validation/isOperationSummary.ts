import type { OperationSummary } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isPositiveInteger } from "./isPositiveInteger";

const UNAVAILABLE_REASONS = [
  "host-unconfigured",
  "person-denied",
  "route-unavailable",
];

function isAvailability(
  value: unknown
): value is OperationSummary["availability"] {
  if (isClosedRecord(value, ["state"]) && value.state === "available") {
    return true;
  }
  return (
    isClosedRecord(value, ["state", "reason"]) &&
    value.state === "unavailable" &&
    typeof value.reason === "string" &&
    UNAVAILABLE_REASONS.includes(value.reason)
  );
}

export function isOperationSummary(value: unknown): value is OperationSummary {
  if (
    !isClosedRecord(value, [
      "operationId",
      "contract",
      "outputModality",
      "recommended",
      "availability",
      "museActions",
    ])
  ) {
    return false;
  }
  const actions = value.museActions;
  if (actions !== undefined) {
    if (value.outputModality === "image") {
      if (
        !(
          isClosedRecord(actions, ["replace"]) &&
          (actions.replace === "default" || actions.replace === "eligible")
        )
      ) {
        return false;
      }
    } else if (
      value.outputModality !== "text" ||
      !isClosedRecord(actions, ["nameText", "nameImage", "findObjects"]) ||
      !Object.values(actions).every((flag) => typeof flag === "boolean")
    ) {
      return false;
    }
  }
  const contract = value.contract;
  return (
    typeof value.operationId === "string" &&
    value.operationId.length > 0 &&
    isClosedRecord(contract, ["contractId", "revision", "fingerprint"]) &&
    typeof contract.contractId === "string" &&
    isPositiveInteger(contract.revision) &&
    typeof contract.fingerprint === "string" &&
    /^sha256:[0-9a-f]{64}$/.test(contract.fingerprint) &&
    (value.outputModality === "text" ||
      value.outputModality === "image" ||
      value.outputModality === "video" ||
      value.outputModality === "audio" ||
      value.outputModality === "model") &&
    typeof value.recommended === "boolean" &&
    isAvailability(value.availability)
  );
}
