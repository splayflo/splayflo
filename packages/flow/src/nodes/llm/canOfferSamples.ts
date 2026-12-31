import type { LlmModality } from "@splayflo/models";
import type { ModelCatalogState } from "@/stores/modelCatalog";

/** A sibling's answer cannot turn a failed lookup into a sample action. */
export function canOfferSamples(
  access: ModelCatalogState["access"],
  output: LlmModality
) {
  return access?.liveUnavailable === true && access.live.includes(output);
}
