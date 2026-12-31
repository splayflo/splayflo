import { FLOW_CANVAS_SNAPSHOT_KEY_PREFIX } from "./constants";

/**
 * The stored snapshot text exactly as saved, or null when none is stored.
 * Storage errors propagate: the caller decides what an unreadable key means.
 */
export function readCanvasSnapshotText(
  storage: Storage,
  id: string
): string | null {
  return storage.getItem(`${FLOW_CANVAS_SNAPSHOT_KEY_PREFIX}${id}`);
}
