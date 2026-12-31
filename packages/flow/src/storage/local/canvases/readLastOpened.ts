import { CANVAS_LAST_OPENED_KEY } from "@/storage/constants";

/** The id of the canvas this device opened last, or null. Callers check it is still listed. */
export function readLastOpened(storage: Storage): string | null {
  try {
    return storage.getItem(CANVAS_LAST_OPENED_KEY);
  } catch {
    return null;
  }
}
