import type { RoutePolicy } from "@splayflo/models/contracts/types";
import { isClosedRecord } from "./isClosedRecord";
import { isStringSet } from "./isStringSet";
export function isRoutePolicy(value: unknown): value is RoutePolicy {
  if (isClosedRecord(value, ["kind"]) && value.kind === "host-managed-core") {
    return true;
  }
  if (
    isClosedRecord(value, ["kind", "endpointId"]) &&
    value.kind === "exact-endpoint"
  ) {
    return (
      typeof value.endpointId === "string" && value.endpointId.trim().length > 0
    );
  }
  if (isClosedRecord(value, ["kind", "provider"]) && value.kind === "pinned") {
    return (
      typeof value.provider === "string" && value.provider.trim().length > 0
    );
  }
  return (
    isClosedRecord(value, ["kind", "providers", "fallbackOrder"]) &&
    value.kind === "reviewed-set" &&
    isStringSet(value.providers) &&
    value.providers.length > 0 &&
    isStringSet(value.fallbackOrder) &&
    value.fallbackOrder.length > 0 &&
    value.fallbackOrder.every(
      (provider) =>
        Array.isArray(value.providers) && value.providers.includes(provider)
    )
  );
}
