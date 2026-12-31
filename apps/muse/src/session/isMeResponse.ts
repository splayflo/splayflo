import { isRecord } from "@splayflo/flow";
import type { MeResponse } from "@splayflo/wire";

/** A `GET /api/me` body Muse can act on. */
export function isMeResponse(value: unknown): value is MeResponse {
  return (
    isRecord(value) &&
    typeof value.id === "string" &&
    value.id !== "" &&
    typeof value.email === "string" &&
    typeof value.name === "string" &&
    (value.role === "admin" || value.role === "user") &&
    typeof value.development === "boolean"
  );
}
