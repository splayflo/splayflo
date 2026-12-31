import type { JsonValue } from "./types";

/** Only ancestors are tracked: shared children are valid JSON, cycles are not. */
export function normalizeJsonValue(
  value: unknown,
  ancestors = new Set<unknown>()
): JsonValue {
  if (
    value === null ||
    typeof value === "string" ||
    typeof value === "boolean"
  ) {
    return value;
  }
  if (typeof value === "number" && Number.isFinite(value)) {
    return Object.is(value, -0) ? 0 : value;
  }
  if (typeof value !== "object" || ancestors.has(value)) {
    throw new Error("Contract JSON contains a non-JSON value or cycle");
  }
  if (
    !(
      Array.isArray(value) ||
      Object.getPrototypeOf(value) === Object.prototype ||
      Object.getPrototypeOf(value) === null
    )
  ) {
    throw new Error("Contract JSON requires plain objects");
  }
  if (Reflect.ownKeys(value).some((key) => typeof key === "symbol")) {
    throw new Error("Contract JSON cannot contain symbol keys");
  }
  const nextAncestors = new Set(ancestors).add(value);
  if (Array.isArray(value)) {
    return Array.from(value, (item) => normalizeJsonValue(item, nextAncestors));
  }
  const entries: [string, JsonValue][] = [];
  for (const key of Object.keys(value).sort()) {
    const item: unknown = Reflect.get(value, key);
    if (item !== undefined) {
      entries.push([key, normalizeJsonValue(item, nextAncestors)]);
    }
  }
  return Object.fromEntries(entries);
}
