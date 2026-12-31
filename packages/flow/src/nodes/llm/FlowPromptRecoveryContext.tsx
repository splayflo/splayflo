import { useStore } from "@nanostores/react";
import {
  CANVAS_NODES,
  type NodeIncarnation,
  readNodeIncarnation,
} from "@splayflo/sync";
import { createContext, type ReactNode, useContext } from "react";
import { useCanvasDoc } from "@/canvasDoc/useCanvasDoc";

type PromptField = "context" | "user";
export type FlowPromptRecoveryNotice = (
  nodeId: string,
  field: PromptField,
  incarnation: NodeIncarnation | null,
  focusPrompt: () => void
) => ReactNode;

const PromptRecovery = createContext<FlowPromptRecoveryNotice | null>(null);

export const FlowPromptRecoveryProvider = PromptRecovery.Provider;

export function PromptRecoveryNotice({
  nodeId,
  field,
  focusPrompt,
}: {
  nodeId: string;
  field: PromptField;
  focusPrompt: () => void;
}) {
  const notice = useContext(PromptRecovery);
  const { $doc } = useCanvasDoc();
  const doc = useStore($doc);
  return (
    notice?.(
      nodeId,
      field,
      readNodeIncarnation(doc?.getMap(CANVAS_NODES).get(nodeId)),
      focusPrompt
    ) ?? null
  );
}
