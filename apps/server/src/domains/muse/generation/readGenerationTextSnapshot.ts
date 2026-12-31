import type { GenerationTextSnapshot } from "@splayflo/wire";
import type { createGenerationStore } from "./createGenerationStore";
import type { TextSnapshots } from "./createTextSnapshot";
import type { GenerationOwner } from "./types";

export function readGenerationTextSnapshot(
  store: ReturnType<typeof createGenerationStore>,
  snapshots: TextSnapshots,
  owner: GenerationOwner,
  batchId: string,
  runId: string
): GenerationTextSnapshot | null {
  const run = store.getRun(owner, runId);
  if (run?.kind !== "text" || run.batchId !== batchId) {
    return null;
  }
  const identity = { batchId, runId };
  if (run.execution === "executing") {
    const active = snapshots.read(owner.personId, identity);
    if (active) {
      return active;
    }
  }
  const receipt = run.deliveryReceipt;
  return {
    ...identity,
    epoch: snapshots.epoch,
    sequence: 0,
    execution: run.execution,
    reasoning: "",
    text:
      run.execution === "succeeded" && run.result?.kind === "text"
        ? run.result.text
        : "",
    ...(receipt?.status === "delivered"
      ? { history: { versionId: receipt.versionId, number: receipt.number } }
      : {}),
  };
}
