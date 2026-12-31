import { CANVAS_META_KEY_PREFIX } from "@/storage/constants";
import type { StoredCanvasMeta } from "@/storage/types";
import { isRecord } from "@/utils/isRecord";

/** The canvas's display meta, or null when missing or unreadable: it only feeds the switcher. */
export function readCanvasMeta(
  storage: Storage,
  id: string
): StoredCanvasMeta | null {
  try {
    const raw = storage.getItem(`${CANVAS_META_KEY_PREFIX}${id}`);

    if (raw === null) {
      return null;
    }

    const parsed: unknown = JSON.parse(raw);

    return isRecord(parsed) &&
      typeof parsed.updatedAt === "number" &&
      typeof parsed.nodeCount === "number"
      ? { updatedAt: parsed.updatedAt, nodeCount: parsed.nodeCount }
      : null;
  } catch {
    return null;
  }
}
