import { isRecord } from "./isRecord";

/**
 * A storage write refused for lack of space. Browsers throw a `DOMException`
 * named `QuotaExceededError`; the name is checked rather than the class, so a
 * test's or another realm's exception counts too.
 */
export function isStorageFullError(error: unknown): boolean {
  return (
    (error instanceof Error || isRecord(error)) &&
    "name" in error &&
    error.name === "QuotaExceededError"
  );
}
