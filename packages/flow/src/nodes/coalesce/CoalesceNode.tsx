import { Node } from "@splayflo/uikit";
import { useNodesData, useReactFlow, useStore } from "@xyflow/react";
import * as React from "react";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { reduceValuesEqual } from "@/nodes/reduce/reduceValuesEqual";
import {
  $flowLlmCompletions,
  type FlowLlmCompletion,
} from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import {
  $flowRuns,
  type FlowRunResult,
  recordFlowRun,
} from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { useOutputSocket } from "@/utils/useOutputSocket/useOutputSocket";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { getCoalesceNodeState } from "./getCoalesceNodeState";
import { resolveCoalesceValue } from "./resolveCoalesceValue";
import type { CoalesceNodeConfig } from "./types";

type IncomingWire = { source: string; sourceHandle: string } | null;

type EdgeLike = {
  source: string;
  sourceHandle?: string | null;
  target?: string | null;
  targetHandle?: string | null;
};

type SourceNode = { id: string; data: Record<string, unknown> };

function incomingWire(
  edges: readonly EdgeLike[],
  nodeId: string,
  handleId: string
): IncomingWire {
  const edge = edges.find(
    (candidate) =>
      candidate.target === nodeId && candidate.targetHandle === handleId
  );
  if (edge === undefined) {
    return null;
  }
  return { source: edge.source, sourceHandle: edge.sourceHandle ?? "" };
}

function incomingWireEqual(a: IncomingWire, b: IncomingWire): boolean {
  if (a === b) {
    return true;
  }
  if (a === null || b === null) {
    return false;
  }
  return a.source === b.source && a.sourceHandle === b.sourceHandle;
}

function resolveIncoming(
  incoming: IncomingWire,
  sources: readonly SourceNode[],
  runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>,
  config: CoalesceNodeConfig
): { value: unknown; datatype: string | null } {
  if (incoming === null) {
    return { value: undefined, datatype: null };
  }
  const source = sources.find((node) => node.id === incoming.source);
  if (source === undefined) {
    return { value: undefined, datatype: null };
  }
  const value = config.resolveSourcePayload(
    source,
    incoming.sourceHandle,
    runs,
    completions
  );
  const datatype =
    config.resolveDatatype?.(source, incoming.sourceHandle) ??
    config.handleDatatypes[incoming.sourceHandle] ??
    null;
  return { value, datatype };
}

function coalesceOutput(
  primary: { value: unknown; datatype: string | null },
  fallback: { value: unknown; datatype: string | null }
): { value: unknown; datatype: string | null } {
  const value = resolveCoalesceValue(primary.value, fallback.value);
  if (value === undefined) {
    return { value: undefined, datatype: null };
  }
  return {
    value,
    datatype:
      primary.value === undefined ? fallback.datatype : primary.datatype,
  };
}

export function CoalesceNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: CoalesceNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);

  const primaryIncoming = useStore(
    (store) => incomingWire(store.edges, id, config.primaryHandle),
    incomingWireEqual
  );
  const fallbackIncoming = useStore(
    (store) => incomingWire(store.edges, id, config.fallbackHandle),
    incomingWireEqual
  );
  const outWired = useStore((store) =>
    store.edges.some(
      (edge) => edge.source === id && edge.sourceHandle === config.outHandle
    )
  );

  const sourceIds = React.useMemo(() => {
    const ids: string[] = [];
    if (primaryIncoming !== null) {
      ids.push(primaryIncoming.source);
    }
    if (fallbackIncoming !== null && !ids.includes(fallbackIncoming.source)) {
      ids.push(fallbackIncoming.source);
    }
    return ids;
  }, [fallbackIncoming, primaryIncoming]);

  const sourceNodes = useNodesData(sourceIds);
  const sources = React.useMemo(
    () =>
      sourceNodes.flatMap((node) =>
        isRecord(node.data) ? [{ id: node.id, data: node.data }] : []
      ),
    [sourceNodes]
  );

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

  const primary = resolveIncoming(
    primaryIncoming,
    sources,
    runs,
    completions,
    config
  );
  const fallback = resolveIncoming(
    fallbackIncoming,
    sources,
    runs,
    completions,
    config
  );
  const { value, datatype } = coalesceOutput(primary, fallback);

  const wiredCount =
    (primaryIncoming === null ? 0 : 1) + (fallbackIncoming === null ? 0 : 1);
  const hasValue = value !== undefined && value !== null;
  const nodeState = getCoalesceNodeState({ wiredCount, hasValue });
  usePublishNodeState(id, nodeState);

  // Coalesce is a pure function of its inputs and costs nothing, so it
  // publishes without waiting for a run. Keep the runner for cascades that run
  // before React re-renders this node.
  React.useEffect(() => {
    if (reduceValuesEqual(data.value, value) && data.datatype === datatype) {
      return;
    }
    updateData({ value, datatype });
  });

  const handleRun = React.useCallback(async (): Promise<NodeRunOutcome> => {
    const edges = reactFlow.getEdges();
    const nodes = reactFlow.getNodes();
    const liveSources = nodes.flatMap((node) =>
      isRecord(node.data) ? [{ id: node.id, data: node.data }] : []
    );
    const fresh = coalesceOutput(
      resolveIncoming(
        incomingWire(edges, id, config.primaryHandle),
        liveSources,
        $flowRuns.get(),
        $flowLlmCompletions.get(),
        config
      ),
      resolveIncoming(
        incomingWire(edges, id, config.fallbackHandle),
        liveSources,
        $flowRuns.get(),
        $flowLlmCompletions.get(),
        config
      )
    );
    if (fresh.value === undefined) {
      return { ok: false, error: "No input has produced a value yet" };
    }
    updateData({ value: fresh.value, datatype: fresh.datatype });
    recordFlowRun({
      nodeId: id,
      kind: "coalesce",
      ranAt: Date.now(),
      payload: "",
    });
    return { ok: true };
  }, [config, id, reactFlow, updateData]);

  useRegisterNodeRunner(id, handleRun);

  const naming = useNodeName(id, "coalesce", data).titleProps;
  const outSocket = useOutputSocket(config.outHandle, data);
  const primaryWired = primaryIncoming !== null;
  const fallbackWired = fallbackIncoming !== null;

  return (
    <Node className="w-72" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status
          hint="Emits Primary when it has a value, otherwise Fallback."
          label={nodeState === "complete" ? "COMPLETE" : ""}
        />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding="fanin"
          emptyHint="Wire the value that should win once it exists."
          handleId={config.primaryHandle}
          label="Primary"
          shape="hexagon"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: primaryWired,
          })}
          subtype="polymorphic"
          wiredCount={primaryWired ? 1 : 0}
        />
        <Node.Row
          binding="fanin"
          emptyHint="Wire the starting value used until Primary resolves."
          handleId={config.fallbackHandle}
          label="Fallback"
          shape="hexagon"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: fallbackWired,
          })}
          subtype="polymorphic"
          wiredCount={fallbackWired ? 1 : 0}
        />
        <Node.OutputRow
          {...outSocket}
          handleId={config.outHandle}
          label="Output"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWired,
          })}
        />
      </Node.Section>
    </Node>
  );
}
