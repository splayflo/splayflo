import { isWireRecord } from "./isWireRecord";
import type { ContractRef } from "./operationSubmission";

export function isContractRef(value: unknown): value is ContractRef {
  return (
    isWireRecord(value, ["contractId", "revision", "fingerprint"]) &&
    typeof value.contractId === "string" &&
    value.contractId.length > 0 &&
    typeof value.revision === "number" &&
    Number.isSafeInteger(value.revision) &&
    value.revision > 0 &&
    typeof value.fingerprint === "string" &&
    /^sha256:[0-9a-f]{64}$/.test(value.fingerprint)
  );
}
