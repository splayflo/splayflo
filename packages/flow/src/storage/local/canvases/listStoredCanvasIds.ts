import { FLOW_CANVAS_SNAPSHOT_KEY_PREFIX } from "./constants";

/** The canvas id of every stored snapshot key, listed or not, in key order. */
export function listStoredCanvasIds(storage: Storage): string[] {
  const ids: string[] = [];
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key?.startsWith(FLOW_CANVAS_SNAPSHOT_KEY_PREFIX)) {
      ids.push(key.slice(FLOW_CANVAS_SNAPSHOT_KEY_PREFIX.length));
    }
  }
  return ids;
}
