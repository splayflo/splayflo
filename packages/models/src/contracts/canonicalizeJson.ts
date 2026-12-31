import { normalizeJsonValue } from "./normalizeJsonValue";

export function canonicalizeJson(value: unknown): string {
  return JSON.stringify(normalizeJsonValue(value));
}
