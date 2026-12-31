import { deepValueEqual } from "@/canvasHistory/deepValueEqual";

/**
 * Undoes on `live` the write that turned `before` into `after` (sync spec §7,
 * "The ledger write", step 5): each key the write changed whose value is
 * still the one it wrote gets its value from `before`, or is deleted when
 * `before` had none. A key written by someone else since, and every key the
 * write left alone, stays as `live` holds it.
 */
export function takeBackDataPatch(
  live: Record<string, unknown>,
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Record<string, unknown> {
  let next = live;
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const wrote = key in after;
    if (wrote === key in before && deepValueEqual(before[key], after[key])) {
      continue;
    }
    const untouched = wrote
      ? key in live && deepValueEqual(live[key], after[key])
      : !(key in live);
    if (!untouched) {
      continue;
    }
    if (key in before) {
      next = { ...next, [key]: before[key] };
    } else {
      const copy = { ...next };
      Reflect.deleteProperty(copy, key);
      next = copy;
    }
  }
  return next;
}
