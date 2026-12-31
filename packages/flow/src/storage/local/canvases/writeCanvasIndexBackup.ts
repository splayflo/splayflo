import { isStorageFullError } from "@/utils/isStorageFullError";
import {
  CANVAS_INDEX_BACKUP_KEY,
  LIST_BACKUP_STORAGE_FULL_MESSAGE,
} from "./constants";

/**
 * Keeps an unreadable list's text before a rebuild writes over the list. The
 * first backup goes under the backup key; a later one under `<key>:<time>`
 * (then `-2`, `-3`, … should that be taken), so no backup ever replaces
 * another. A refused write throws and stops the rebuild. The message
 * explains when storage is full.
 */
export function writeCanvasIndexBackup(
  storage: Storage,
  text: string,
  now: () => number
): void {
  let key = CANVAS_INDEX_BACKUP_KEY;
  if (storage.getItem(key) !== null) {
    const stamped = `${CANVAS_INDEX_BACKUP_KEY}:${now()}`;
    key = stamped;
    for (let copy = 2; storage.getItem(key) !== null; copy += 1) {
      key = `${stamped}-${copy}`;
    }
  }
  try {
    storage.setItem(key, text);
  } catch (error) {
    if (isStorageFullError(error)) {
      throw new Error(LIST_BACKUP_STORAGE_FULL_MESSAGE, { cause: error });
    }
    throw error;
  }
}
