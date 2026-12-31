import { useStore } from "@nanostores/react";
import {
  modelRecoveryAction,
  type UseModelCatalogResult,
} from "@splayflo/flow";
import {
  $llmMock,
  AnimatePresence,
  CanvasNotice,
  cn,
  ExpandBlock,
} from "@splayflo/uikit";
import type * as React from "react";

type GenerationNoticeProps = {
  inline?: boolean;
  onOpenProviders: () => void;
  providerTrigger: React.RefObject<HTMLButtonElement | null>;
  providerMode: UseModelCatalogResult["providerMode"];
};

/** Only a server reply can distinguish an unavailable provider from a sample request. */
export function GenerationNotice({
  inline = false,
  onOpenProviders,
  providerTrigger,
  providerMode,
}: GenerationNoticeProps) {
  const samples = useStore($llmMock);
  const disconnected =
    providerMode === "mock-only" || providerMode === "unconfigured";
  const unknown = providerMode === "unknown";

  const notice = unknown ? (
    <CanvasNotice action={modelRecoveryAction(false)}>
      Couldn’t load the model list. Generation is unavailable.
    </CanvasNotice>
  ) : disconnected ? (
    <CanvasNotice
      action={{
        label: "Models & providers",
        dialogTriggerRef: providerTrigger,
        onClick: onOpenProviders,
      }}
    >
      <strong className="font-semibold text-foreground">
        No AI providers connected.
      </strong>{" "}
      {samples
        ? "Runs return sample results only."
        : "Live generation is unavailable."}
    </CanvasNotice>
  ) : samples ? (
    <CanvasNotice>
      Mock LLM is on. Runs return sample results without contacting a provider.
    </CanvasNotice>
  ) : null;

  return (
    <AnimatePresence initial={false}>
      {notice ? (
        <ExpandBlock
          className={cn("flex justify-center", inline && "px-4 pt-2")}
          containerClassName={inline ? "w-full shrink-0" : "max-w-full"}
          key="generation"
        >
          {notice}
        </ExpandBlock>
      ) : null}
    </AnimatePresence>
  );
}
