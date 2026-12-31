import { isRecord } from "@/utils/isRecord";

/**
 * Structural equality for the values a projection holds. Identity is not
 * enough: a settings object is rebuilt on every change, and a media ref is
 * rebuilt on every resolve.
 */
export function deepValueEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((item, index) => deepValueEqual(item, b[index]))
    );
  }
  if (isRecord(a) && isRecord(b)) {
    const keysA = Object.keys(a);
    const keysB = Object.keys(b);
    return (
      keysA.length === keysB.length &&
      keysA.every((key) => key in b && deepValueEqual(a[key], b[key]))
    );
  }
  return false;
}
