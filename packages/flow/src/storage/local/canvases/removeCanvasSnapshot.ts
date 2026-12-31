import { FLOW_CANVAS_SNAPSHOT_KEY_PREFIX } from "./constants";

export function removeCanvasSnapshot(
  id: string,
  storage: Storage = localStorage
): void {
  try {
    storage.removeItem(`${FLOW_CANVAS_SNAPSHOT_KEY_PREFIX}${id}`);
  } catch (error) {
    console.warn("flow: failed to remove canvas snapshot", error);
  }
}
