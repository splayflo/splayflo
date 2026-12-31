import { Node, SegmentedControl } from "@splayflo/uikit";
import {
  type Node as FlowNode,
  useNodeConnections,
  useNodesData,
  useReactFlow,
} from "@xyflow/react";
import * as React from "react";
import { flushSync } from "react-dom";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { useCanvasWriterStatus } from "@/editor/FlowPersistenceContext";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { reduceValuesEqual } from "@/nodes/reduce/reduceValuesEqual";
import { PAIR_IN, PAIR_OUT } from "@/nodes/sequences/constants";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowTextEditorHistories } from "@/stores/flowTextEditorHistories";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { useOutputSocket } from "@/utils/useOutputSocket/useOutputSocket";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { makeSequencePairs } from "./makeSequencePairs";
import { PairPreview } from "./PairPreview";
import { readPairMode } from "./readPairMode";
import {
  PAIR_OUTPUT,
  type PairSourceData,
  readSequencePairs,
} from "./readSequencePairs";
import type { PairNeighborsConfig } from "./types";

const MODES = [
  { value: "adjacent", label: "Adjacent" },
  { value: "loop", label: "Close loop" },
  { value: "each", label: "Loop each" },
];

export function PairNeighborsNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: PairSourceData;
  dragging?: boolean;
  config: PairNeighborsConfig;
}) {
  const canvasId = useFlowCanvasId();
  const history = useCanvasHistory();
  const writer = useCanvasWriterStatus();
  const { getNodes, getEdges, updateNodeData } =
    useReactFlow<FlowNode<PairSourceData>>();
  const connections = useNodeConnections({
    handleType: "target",
    handleId: PAIR_IN,
  });
  const input = connections.length === 1 ? connections[0] : undefined;
  const source = useNodesData(input?.source ?? "");
  const outputWired =
    useNodeConnections({ handleType: "source", handleId: PAIR_OUT }).length > 0;
  const historyKeys = input ? [llmHistoryKey(canvasId, input.source)] : [];
  const llm = useStoreSlice(
    $flowLlmHistories,
    (all) => pickRecordKeys(all, historyKeys),
    shallowEqualRecords
  );
  const textEditor = useStoreSlice(
    $flowTextEditorHistories,
    (all) => pickRecordKeys(all, historyKeys),
    shallowEqualRecords
  );
  const mode = readPairMode(data.mode);
  const items = React.useMemo(
    () =>
      source && input
        ? config.resolveSourceCollection(
            source,
            input.sourceHandle,
            { llm, textEditor },
            canvasId
          )
        : [],
    [source, input, config, llm, textEditor, canvasId]
  );
  const pairs = React.useMemo(
    () => makeSequencePairs(items, mode),
    [items, mode]
  );

  React.useEffect(() => {
    const projected = data[PAIR_OUTPUT];
    if (
      (projected && projected.mode !== mode) ||
      !reduceValuesEqual(readSequencePairs(data), pairs)
    ) {
      updateNodeData(id, { [PAIR_OUTPUT]: { mode, pairs } });
    }
  }, [data, pairs, mode, id, updateNodeData]);

  // Re-read the source during a downstream Run so an immediately preceding
  // upstream runner cannot leave the video generator reading the old pairs.
  const refresh = React.useCallback(async (): Promise<NodeRunOutcome> => {
    const liveInputs = getEdges().filter(
      (edge) => edge.target === id && edge.targetHandle === PAIR_IN
    );
    const edge = liveInputs.length === 1 ? liveInputs[0] : undefined;
    const nodes = getNodes();
    const sourceNode = nodes.find((node) => node.id === edge?.source);
    const current = nodes.find((node) => node.id === id);
    if (!(edge && sourceNode && current)) {
      return {
        ok: false,
        error: "Connect an ordered image collection to Pair neighbors.",
      };
    }
    const nextMode = readPairMode(current.data.mode);
    const incoming = config.resolveSourceCollection(
      sourceNode,
      edge.sourceHandle,
      {
        llm: $flowLlmHistories.get(),
        textEditor: $flowTextEditorHistories.get(),
      },
      canvasId
    );
    const nextPairs = makeSequencePairs(incoming, nextMode);
    if (!reduceValuesEqual(readSequencePairs(current.data), nextPairs)) {
      flushSync(() =>
        updateNodeData(id, {
          [PAIR_OUTPUT]: { mode: nextMode, pairs: nextPairs },
        })
      );
    }
    return nextPairs.length
      ? { ok: true }
      : { ok: false, error: "Select images to form a frame pair." };
  }, [canvasId, config, getEdges, getNodes, id, updateNodeData]);
  useRegisterNodeRunner(id, refresh);
  const state = readSequencePairs(data).length ? "complete" : "idle";
  usePublishNodeState(id, state);
  const naming = useNodeName(id, "pairNeighbors", data).titleProps;
  const outSocket = useOutputSocket(PAIR_OUT, data);
  return (
    <Node className="w-[330px]" lifted={dragging} state={state}>
      <Node.Header>
        <Node.Status hint="Builds first and last frame pairs from the incoming image order." />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>
      <Node.Section>
        <Node.Row
          binding="wired"
          emptyHint="Connect an ordered image collection."
          handleId={PAIR_IN}
          label="Images"
          required
          shape="diamond"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: Boolean(input),
          })}
          subtype="raster"
          wiredValue={
            input
              ? `${items.length} image${items.length === 1 ? "" : "s"}`
              : undefined
          }
        />
      </Node.Section>
      <Node.Section className="nodrag nopan">
        <SegmentedControl
          disabled={writer !== "owner"}
          items={MODES}
          onValueChange={(value) => {
            const next = readPairMode(value);
            if (writer === "owner" && next !== mode) {
              history.record(
                "Change frame pairing",
                () => updateNodeData(id, { mode: next }),
                { scope: fieldScope(id, ["mode"]) }
              );
            }
          }}
          value={mode}
        />
        <PairPreview mode={mode} pairs={pairs} />
      </Node.Section>
      <Node.Section>
        <Node.OutputRow
          {...outSocket}
          handleId={PAIR_OUT}
          label="Frame pairs"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outputWired,
          })}
        />
      </Node.Section>
    </Node>
  );
}
