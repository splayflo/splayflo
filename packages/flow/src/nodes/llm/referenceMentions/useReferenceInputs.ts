import type {
  PromptReferenceMention,
  PromptReferenceOption,
} from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import type { InputInventory } from "@/nodes/llm/inputRouting/types";
import { useKeyframeThumbs } from "@/nodes/llm/keyframes/useKeyframeThumbs";
import type { FansOutSourceFn } from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";
import type { LlmResolvedInput } from "@/nodes/llm/types";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import {
  collectReferenceInputs,
  type ReferenceEdge,
} from "./collectReferenceInputs";
import { restoreReferenceWire } from "./restoreReferenceWire";

type RowMedia = {
  preview: boolean;
  thumbnail?: string;
  durationSeconds?: number;
};

export function useReferenceInputs({
  enabled,
  imagesOnly = false,
  nodeId,
  handleId,
  inputs,
  edges,
  inventory,
  fansOutSource,
}: {
  enabled: boolean;
  imagesOnly?: boolean;
  nodeId: string;
  handleId: string;
  inputs: readonly LlmResolvedInput[];
  edges: readonly ReferenceEdge[];
  inventory: InputInventory;
  fansOutSource?: FansOutSourceFn;
}) {
  const registry = useFlowRegistry();
  const flow = useReactFlow();
  const history = useCanvasHistory();
  const owner = useCanvasWriterStatus() === "owner";
  const sources = React.useMemo(
    () =>
      enabled
        ? collectReferenceInputs(inputs, edges, inventory, imagesOnly)
        : [],
    [enabled, inputs, edges, inventory, imagesOnly]
  );
  const thumbs = useKeyframeThumbs(sources.map((source) => source.assetId));
  const media = React.useMemo(() => {
    const options: PromptReferenceOption[] = [];
    const rowMedia = new Map<string, RowMedia>();
    for (const { assetId, durationSeconds, ...mention } of sources) {
      const thumbnail = assetId ? thumbs.get(assetId) : undefined;
      options.push({ ...mention, thumbnail });
      rowMedia.set(mention.edgeId, {
        preview: true,
        thumbnail,
        durationSeconds,
      });
    }
    return { options, rowMedia };
  }, [sources, thumbs]);

  const ranks = React.useRef(new Map<string, number>());
  React.useEffect(() => {
    if (enabled) {
      for (const input of inputs) {
        ranks.current.set(input.edgeId, input.inputIndex);
      }
    }
  }, [enabled, inputs]);

  const repair = React.useCallback(
    (
      mention: PromptReferenceMention,
      current: ReturnType<typeof flow.getEdges>
    ) =>
      enabled && owner && (!imagesOnly || mention.kind === "image")
        ? restoreReferenceWire({
            mention,
            edges: current,
            getNode: flow.getNode,
            registry,
            nodeId,
            handleId,
            fansOutSource,
            previousRank: ranks.current.get(mention.edgeId),
          })
        : current,
    [
      enabled,
      owner,
      flow,
      registry,
      nodeId,
      handleId,
      fansOutSource,
      imagesOnly,
    ]
  );
  const missingName = React.useCallback(
    (mention: PromptReferenceMention) => {
      const source = flow.getNode(mention.sourceId);
      return source ? getSourceLabel(source, mention.sourceHandle) : undefined;
    },
    [flow]
  );
  const canReconnect = React.useCallback(
    (mention: PromptReferenceMention) => {
      const current = flow.getEdges();
      return repair(mention, current) !== current;
    },
    [flow, repair]
  );
  const onReconnect = React.useCallback(
    (mention: PromptReferenceMention) => {
      if (canReconnect(mention)) {
        history.record(
          "Reconnect reference",
          () => {
            flow.setEdges((current) => repair(mention, current));
          },
          { scope: STRUCTURE_SCOPE }
        );
      }
    },
    [canReconnect, history, flow, repair]
  );
  return { ...media, canReconnect, onReconnect, missingName };
}
