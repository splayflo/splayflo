import type { LlmRunSlot } from "./flowLlmRunStreams";

/** Compare the identity, order, and lifecycle fields that a run shell reads. */
export function sameRunSlots(
  a: readonly LlmRunSlot[],
  b: readonly LlmRunSlot[]
): boolean {
  if (a.length !== b.length) {
    return false;
  }
  return a.every((slot, index) => {
    const other = b[index];
    return (
      other !== undefined &&
      slot.runId === other.runId &&
      slot.launchIndex === other.launchIndex &&
      slot.status === other.status
    );
  });
}
