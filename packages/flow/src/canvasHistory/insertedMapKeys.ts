import * as Y from "yjs";

/**
 * The keys of `map` that a transaction set and that hold a value after it:
 * for the canvas's `nodes` map, the cards that undoing the transaction would
 * remove again (Yjs editor model spec §3, "Item meta").
 */
export function insertedMapKeys(
  changedParentTypes: Iterable<readonly [unknown, readonly unknown[]]>,
  map: Pick<Y.Map<unknown>, "has">
): string[] {
  const keys = new Set<string>();
  for (const [type, events] of changedParentTypes) {
    if (!Object.is(type, map)) {
      continue;
    }
    for (const event of events) {
      if (!(event instanceof Y.YMapEvent && Object.is(event.target, map))) {
        continue;
      }
      for (const key of event.keysChanged) {
        if (typeof key === "string" && map.has(key)) {
          keys.add(key);
        }
      }
    }
  }
  return [...keys];
}
