import type { AcceptedProvenance } from "@splayflo/wire";
import type { GenerationDraft } from "./types";

export function withAcceptedProvenance(
  draft: GenerationDraft,
  accepted: AcceptedProvenance
): GenerationDraft {
  return {
    ...draft,
    modelRef: accepted.modelRef,
    operation: accepted.operationId,
    accepted,
    ...(accepted.routePolicy.kind === "exact-endpoint"
      ? { endpoint: accepted.routePolicy.endpointId }
      : {}),
  };
}
