import { Node } from "@splayflo/uikit";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { READ_ONLY_CANVAS_ERROR } from "@/nodes/llm/constants";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import {
  MODEL_VIEW_KIND,
  MODEL_VIEW_MESSAGES,
  MODEL_VIEW_STATE_LABELS,
} from "./constants";
import { getModelViewNodeState } from "./getModelViewNodeState";
import { ModelViewCard } from "./ModelViewCard";
import { readModelViewData } from "./readModelViewData";
import { toModelRef } from "./toModelRef";
import type { ModelRef, ModelViewNodeConfig } from "./types";
import { useModelStage } from "./useModelStage";

type Wire = { source: string; sourceHandle: string | null };
const sameWire = (a: Wire | null, b: Wire | null) =>
  a === b ||
  (a !== null &&
    b !== null &&
    a.source === b.source &&
    a.sourceHandle === b.sourceHandle);

export function ModelViewNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging: boolean;
  config: ModelViewNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const owner = useCanvasWriterStatus() === "owner";

  // The one wire into the input, and the model it carries now.
  const wire = useStore((store) => {
    const edge = store.edges.find(
      (item) => item.target === id && item.targetHandle === config.inHandle
    );
    return edge === undefined
      ? null
      : { source: edge.source, sourceHandle: edge.sourceHandle ?? null };
  }, sameWire);
  const sourceIds = React.useMemo(
    () => (wire === null ? [] : [wire.source]),
    [wire]
  );
  const sourceNodes = useNodesData(sourceIds);
  const runs = useStoreSlice(
    $flowRuns,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const completions = useStoreSlice(
    $flowLlmCompletions,
    (all) => pickRecordKeys(all, sourceIds),
    shallowEqualRecords
  );
  const sourceNode = sourceNodes[0];
  const sourceModel =
    wire !== null && sourceNode !== undefined && isRecord(sourceNode.data)
      ? toModelRef(
          config.resolveSourcePayload(
            { id: sourceNode.id, data: sourceNode.data },
            wire.sourceHandle,
            runs,
            completions
          )
        )
      : null;
  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;
  const passWired =
    useNodeConnections({ handleType: "source", handleId: config.passHandle })
      .length > 0;

  const stored = readModelViewData(data);

  // The app's resolver sees one node and no graph, so the source's model is
  // materialized into this node's own data (a local key), as the viewer's
  // pass-through does. A system write: no history step. A reader writes nothing.
  const sourceAssetId = sourceModel?.assetId ?? null;
  const storedAssetId = stored.model?.assetId ?? null;
  React.useEffect(() => {
    if (owner && sourceAssetId !== storedAssetId) {
      updateData({ model: sourceModel });
    }
  });

  // A reader materializes nothing, so its stage shows the source's model.
  const { view, stage } = useModelStage({
    id,
    data,
    owner,
    shown: owner ? stored.model : sourceModel,
    emptyStatus: {
      text:
        wire === null
          ? MODEL_VIEW_MESSAGES.nothingWired
          : MODEL_VIEW_MESSAGES.runToMake,
      tone: "muted",
    },
    render: config.renderModelView,
  });

  // The runner: a cascade calls it before React renders, so it reads the
  // source through the canvas and materializes the model itself before drawing.
  const readSourceNow = (): ModelRef | null => {
    const edge = reactFlow
      .getEdges()
      .find(
        (item) => item.target === id && item.targetHandle === config.inHandle
      );
    const node =
      edge === undefined ? undefined : reactFlow.getNode(edge.source);
    if (edge === undefined || node === undefined || !isRecord(node.data)) {
      return null;
    }
    return toModelRef(
      config.resolveSourcePayload(
        { id: node.id, data: node.data },
        edge.sourceHandle ?? null,
        $flowRuns.get(),
        $flowLlmCompletions.get()
      )
    );
  };
  const handleRun = async (): Promise<NodeRunOutcome> => {
    if (!owner) {
      return { ok: false, error: READ_ONLY_CANVAS_ERROR };
    }
    const model = readSourceNow();
    if (model === null) {
      return { ok: false, error: MODEL_VIEW_MESSAGES.runToMake };
    }
    const nodeNow = reactFlow.getNode(id);
    const now = readModelViewData(
      nodeNow !== undefined && isRecord(nodeNow.data) ? nodeNow.data : {}
    );
    if (now.model?.assetId !== model.assetId) {
      flushSync(() => updateData({ model }));
    }
    const drawn = await view.draw({ model, view: now.view, look: now.look });
    return drawn.ok ? { ok: true } : drawn;
  };
  useRegisterNodeRunner(id, handleRun);

  const nodeState = getModelViewNodeState({
    wired: wire !== null,
    model: stored.model,
    viewCurrent: view.current,
  });
  usePublishNodeState(id, nodeState);

  const naming = useNodeName(id, MODEL_VIEW_KIND, data).titleProps;

  return (
    <ModelViewCard
      file={sourceModel}
      headerActions={<NodeCloseButton />}
      headerLabel={MODEL_VIEW_STATE_LABELS[nodeState]}
      input={{ handleId: config.inHandle, wired: wire !== null }}
      lifted={dragging}
      modelHandle={config.passHandle}
      modelWired={passWired}
      nodeState={nodeState}
      outHandle={config.outHandle}
      outputWired={outWired}
      stage={stage}
      stageContent={config.renderStage?.(id, stage)}
      title={<Node.Title {...naming} />}
    />
  );
}
