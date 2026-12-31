import type { LlmModality } from "@splayflo/models";
import { $modelCatalog } from "@/stores/modelCatalog";

/** Never persist an unrelated fallback while waiting for the server choice.
 * A server without keys still returns valid defaults, so drafts work there.
 */
export function modelCreationIssue(modality?: LlmModality) {
  const { access, isLoading } = $modelCatalog.get();
  if (!(modality && access) || access.live.includes(modality)) {
    return;
  }
  return isLoading
    ? `Loading ${modality} models. Try adding this card again shortly.`
    : `Couldn’t load ${modality} models. Open Models & providers and refresh the list.`;
}
