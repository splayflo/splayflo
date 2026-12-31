import { CANVAS_META_KEY_PREFIX } from "@/storage/constants";

export function removeCanvasMeta(storage: Storage, id: string): void {
  storage.removeItem(`${CANVAS_META_KEY_PREFIX}${id}`);
}
