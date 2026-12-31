import type { FlowCanvasMeta } from "@/canvases/types";
import { readCanvasMeta } from "./readCanvasMeta";

/**
 * List entries for stored snapshots the list lost, named "Recovered canvas
 * N" from `firstNumber`: oldest save first (a canvas never saved since the
 * seam has no meta key, and goes first), dated by that save, else by now.
 * `rebuildList` and the cleanup pass's recovery share it.
 */
export function recoveredCanvasEntries(
  storage: Storage,
  ids: readonly string[],
  now: () => number,
  firstNumber: number
): FlowCanvasMeta[] {
  return ids
    .map((id) => ({ id, savedAt: readCanvasMeta(storage, id)?.updatedAt }))
    .sort(
      (a, b) =>
        (a.savedAt ?? Number.NEGATIVE_INFINITY) -
          (b.savedAt ?? Number.NEGATIVE_INFINITY) || a.id.localeCompare(b.id)
    )
    .map(({ id, savedAt }, index): FlowCanvasMeta => {
      const time = savedAt ?? now();
      return {
        id,
        name: `Recovered canvas ${firstNumber + index}`,
        createdAt: time,
        updatedAt: time,
      };
    });
}
