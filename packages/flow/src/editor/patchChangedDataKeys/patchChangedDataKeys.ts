import { deepValueEqual } from "@/canvasHistory/deepValueEqual";

/**
 * Applies to `live` only what changed from `before` to `after`: keys whose
 * value changed are set, keys `after` dropped are deleted. Every other key
 * of `live`, typing that landed meanwhile included, stays as it is.
 */
export function patchChangedDataKeys(
  live: Record<string, unknown>,
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Record<string, unknown> {
  let next = live;
  for (const key of Object.keys(after)) {
    if (!deepValueEqual(before[key], after[key])) {
      next = { ...next, [key]: after[key] };
    }
  }
  for (const key of Object.keys(before)) {
    if (!(key in after) && key in next) {
      const copy = { ...next };
      Reflect.deleteProperty(copy, key);
      next = copy;
    }
  }
  return next;
}
