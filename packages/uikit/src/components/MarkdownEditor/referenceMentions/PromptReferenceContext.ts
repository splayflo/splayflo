import { createContext } from "react";
import type { PromptReferenceMention, PromptReferenceOption } from "./types";

export type PromptReferenceControls = {
  options: readonly PromptReferenceOption[];
  missingName?: (mention: PromptReferenceMention) => string | undefined;
  canReconnect?: (mention: PromptReferenceMention) => boolean;
  onReconnect?: (mention: PromptReferenceMention) => void;
};

export const PromptReferenceContext = createContext<
  { controls: PromptReferenceControls; readOnly: boolean } | undefined
>(undefined);
