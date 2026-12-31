import { CANVAS_LAST_OPENED_KEY } from "@/storage/constants";

/** A per-device convenience: a failed write is logged, never thrown, so opening a canvas never fails on it. */
export function writeLastOpened(storage: Storage, id: string): void {
  try {
    storage.setItem(CANVAS_LAST_OPENED_KEY, id);
  } catch (error) {
    console.warn("flow: failed to write the last opened canvas", error);
  }
}
