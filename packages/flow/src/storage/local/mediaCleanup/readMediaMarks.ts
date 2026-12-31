import { entries } from "idb-keyval";
import type { MediaStores } from "@/storage/local/media/types";

/**
 * Every cleanup mark: asset id → when a pass first saw the blob unreferenced.
 * A value that is not a finite number reads as no mark, so the pass marks
 * the blob again from now: junk can neither delete early nor pin for good.
 */
export async function readMediaMarks(
  stores: MediaStores
): Promise<Map<string, number>> {
  const marks = new Map<string, number>();
  for (const [key, value] of await entries(stores.marks)) {
    if (
      typeof key === "string" &&
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      marks.set(key, value);
    }
  }
  return marks;
}
