import { isOwnBatch } from "./isOwnBatch";
import type { PersistedJobBatch } from "./types";

/**
 * What a driver finds when it reads the batch it drives back from the canvas
 * document: still its own, taken over by another device, or replaced.
 */
export type DrivenBatchVerdict = "driving" | "taken-over" | "replaced";

/**
 * The check a driver makes before each ledger write (sync spec §10, "Before
 * each ledger write"): `base` is the node's batch as the document holds it
 * (null when it holds none), `drivenBatchId` the batch this device drives,
 * `deviceId` this device's (`null` in the local kind, where every batch is
 * this device's). A batch this device's (`isOwnBatch`) is driven
 * on, whatever its id: only this device writes its id, so such a batch is
 * the driven one, a later Run's of this device, or one from before 3.4
 * (whose legacy job ids `readVideoBatch` reads under a fresh id each time),
 * never another device's run. Another device's batch under the driven id was
 * taken over; under another id, or no batch, a merge replaced it.
 */
export function drivenBatchVerdict<TInput>(
  base: PersistedJobBatch<TInput> | null,
  drivenBatchId: string,
  deviceId: string | null
): DrivenBatchVerdict {
  if (base === null) {
    return "replaced";
  }
  if (isOwnBatch(base, deviceId)) {
    return "driving";
  }
  return base.batchId === drivenBatchId ? "taken-over" : "replaced";
}
