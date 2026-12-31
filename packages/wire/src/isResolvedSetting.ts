import { isWireRecord } from "./isWireRecord";
import type { ResolvedSetting } from "./operationSubmission";

export function isResolvedSetting(value: unknown): value is ResolvedSetting {
  return (
    isWireRecord(value, ["key", "value", "origin"]) &&
    typeof value.key === "string" &&
    value.key.length > 0 &&
    (typeof value.value === "string" ||
      typeof value.value === "boolean" ||
      (typeof value.value === "number" && Number.isFinite(value.value))) &&
    (value.origin === "explicit" ||
      value.origin === "operation-default" ||
      value.origin === "generated")
  );
}
