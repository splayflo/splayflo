import * as Y from "yjs";
import { CANVAS_DELETED_KEY, CANVAS_META } from "./constants";
import { loadDoc } from "./loadDoc";

/**
 * The copy, loaded as a canvas, is flagged deleted, and the device itself set
 * the flag: the item holding it is newer than the device's `before` (a clock
 * at or past the client's clock in `beforeVector`; absent vector or client: 0).
 * A flag the before already held came in from another device.
 */
export function isCopyDeletedByDevice(
  copy: Uint8Array,
  beforeVector: Uint8Array | null
): boolean {
  const meta = loadDoc("canvas", [copy]).getMap(CANVAS_META);
  const item = meta._map.get(CANVAS_DELETED_KEY);
  if (meta.get(CANVAS_DELETED_KEY) !== true || item === undefined) {
    return false;
  }
  const before =
    beforeVector === null
      ? new Map<number, number>()
      : Y.decodeStateVector(beforeVector);
  return item.id.clock >= (before.get(item.id.client) ?? 0);
}
