import { $llmMock } from "@splayflo/uikit";
import { refreshModelCatalog } from "@/stores/modelCatalog";

/** Neither action runs the node or changes the saved model. */
export function modelRecoveryAction(noProvider: boolean) {
  return noProvider
    ? { label: "Use sample results", onClick: () => $llmMock.set(true) }
    : { label: "Refresh models", onClick: refreshModelCatalog };
}
