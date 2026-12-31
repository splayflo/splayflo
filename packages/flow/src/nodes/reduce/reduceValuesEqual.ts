import { isRecord } from "@/utils/isRecord";

/**
 * Structural equality for the JSON-like payloads reduce materializes.
 * Reference equality is not enough: a collection resolver rebuilds media refs
 * on every call, so an identity check would see a "change" each render and
 * republish forever.
 */
export function reduceValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, index) => reduceValuesEqual(item, b[index]))
    );
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return (
      keys.length === Object.keys(b).length &&
      keys.every((key) => reduceValuesEqual(a[key], b[key]))
    );
  }
  return false;
}
