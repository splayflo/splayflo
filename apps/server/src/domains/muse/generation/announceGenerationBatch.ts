import type { GenerationAdmissionDeps } from "./acceptGenerationBatch";
import type { GenerationOwner } from "./types";

export function announceGenerationBatch(
  deps: Pick<GenerationAdmissionDeps, "store" | "announceGeneration">,
  owner: GenerationOwner,
  batchId: string
): void {
  const batch = deps.store.getBatch(owner, batchId);
  if (batch) {
    deps.announceGeneration?.(owner.personId, {
      batchId,
      revision: batch.revision,
    });
  }
}
