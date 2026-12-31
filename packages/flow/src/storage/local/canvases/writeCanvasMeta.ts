import { CANVAS_META_KEY_PREFIX } from "@/storage/constants";
import type { StoredCanvasMeta } from "@/storage/types";

/** Throws when storage refuses the write, so a save can report it. */
export function writeCanvasMeta(
  storage: Storage,
  id: string,
  meta: StoredCanvasMeta
): void {
  storage.setItem(`${CANVAS_META_KEY_PREFIX}${id}`, JSON.stringify(meta));
}
