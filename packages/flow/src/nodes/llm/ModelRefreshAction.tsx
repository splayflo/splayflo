import { useStore } from "@nanostores/react";
import type { LlmModality } from "@splayflo/models";
import { ExpandBlock, Node } from "@splayflo/uikit";
import { AnimatePresence } from "motion/react";
import { $modelCatalog } from "@/stores/modelCatalog";
import { canOfferSamples } from "./canOfferSamples";
import { modelRecoveryAction } from "./modelRecoveryAction";

/** A sample is an explicit choice. A refresh cannot connect a provider. */
export function ModelRefreshAction({
  show,
  output,
}: {
  show: boolean;
  output: LlmModality;
}) {
  const { isLoading, access } = useStore($modelCatalog);
  const action = modelRecoveryAction(canOfferSamples(access, output));
  return (
    <AnimatePresence initial={false}>
      {show && !isLoading ? (
        <ExpandBlock className="pt-3" key="refresh">
          <Node.Action onClick={action.onClick} shape="text" tone="inherit">
            {action.label}
          </Node.Action>
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );
}
