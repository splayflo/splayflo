import type { SyncClaim } from "@/canvasDoc/syncClaim";
import { isRecord } from "./isRecord";

/**
 * A claim as the document holds it (sync spec §9, "Claims"): a `key` and a
 * `deviceId`, both strings. Other fields are allowed, so a later build's
 * claim still reads as one.
 */
export function isSyncClaim(value: unknown): value is SyncClaim {
  return (
    isRecord(value) &&
    typeof value.key === "string" &&
    typeof value.deviceId === "string"
  );
}
