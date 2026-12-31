import { delMany, setMany } from "idb-keyval";
import type { MediaStores } from "@/storage/local/media/types";
import type { MediaMarksPlan } from "./types";

/** Step 3 of a pass: writes the new marks at `time` and clears the others. */
export async function applyMediaMarks(
  stores: MediaStores,
  plan: MediaMarksPlan,
  time: number
): Promise<void> {
  await setMany(
    plan.mark.map((id): [string, number] => [id, time]),
    stores.marks
  );
  await delMany(plan.unmark, stores.marks);
}
