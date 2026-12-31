import {
  Node,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@splayflo/uikit";
import { useNodeConnections, useReactFlow } from "@xyflow/react";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { useFlowCanvasId } from "@/editor/FlowCanvasContext";
import { llmHistoryKey } from "@/llmHistory/llmHistoryKey";
import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import { useFlowRegistry } from "@/registry/FlowRegistryContext";
import { resolveOutputDatatype } from "@/registry/resolveOutputDatatype";
import { $flowLlmHistories } from "@/stores/flowLlmHistories";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { recordFlowRun } from "@/stores/flowRuns";
import { $flowTextEditorHistories } from "@/stores/flowTextEditorHistories";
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
import { applyReduceSelector } from "./applyReduceSelector";
import { getReduceNodeState } from "./getReduceNodeState";
import {
  REDUCE_SELECTOR_KINDS,
  readReduceSelectorKind,
} from "./readReduceSelectorKind";
import { reduceSelectorArity } from "./reduceSelectorArity";
import { reduceValuesEqual } from "./reduceValuesEqual";
import type {
  ReduceNodeConfig,
  ReduceResult,
  ReduceSelectorKind,
} from "./types";

const SELECTOR_LABELS: Record<ReduceSelectorKind, string> = {
  newest: "Newest",
  oldest: "Oldest",
  at: "At ordinal",
  newestN: "Newest N",
  all: "All",
};

function readN(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

export function ReduceNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: ReduceNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const registry = useFlowRegistry();
  const canvasId = useFlowCanvasId();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();
  const inConnections = useNodeConnections({
    handleType: "target",
    handleId: config.inHandle,
  });
  const isWired = inConnections.length > 0;

  // Only the wired source's history matters here.
  const historyKeys = React.useMemo(
    () =>
      inConnections.map((connection) =>
        llmHistoryKey(canvasId, connection.source)
      ),
    [canvasId, inConnections]
  );
  const llmHistories = useStoreSlice(
    $flowLlmHistories,
    (all) => pickRecordKeys(all, historyKeys),
    shallowEqualRecords
  );
  const textEditorHistories = useStoreSlice(
    $flowTextEditorHistories,
    (all) => pickRecordKeys(all, historyKeys),
    shallowEqualRecords
  );
  const outWiredCount = useNodeConnections({
    handleType: "source",
    handleId: config.outHandle,
  }).length;

  const selector = readReduceSelectorKind(data.selector);
  const n = readN(data.n);
  const arity = reduceSelectorArity(selector);
  const hasValue =
    data.value !== undefined &&
    data.value !== null &&
    !(Array.isArray(data.value) && data.value.length === 0);
  const nodeState = getReduceNodeState({ isWired, hasValue });
  usePublishNodeState(id, nodeState);

  const resolveIncoming = React.useCallback((): ReduceResult => {
    const edge = reactFlow
      .getEdges()
      .find(
        (candidate) =>
          candidate.target === id && candidate.targetHandle === config.inHandle
      );
    if (!edge) {
      return { items: [], datatype: null };
    }
    const source = reactFlow.getNodes().find((node) => node.id === edge.source);
    if (!(source && isRecord(source.data))) {
      return { items: [], datatype: null };
    }
    const items = config.resolveSourceCollection(
      { id: source.id, data: source.data },
      edge.sourceHandle,
      { llm: llmHistories, textEditor: textEditorHistories },
      canvasId
    );
    // An empty collection still has an element type: the one its source
    // carries, resolved as that source's own socket and wires resolve it. A
    // generate node with no history yet emits its kind's datatype, not the
    // handle's static one.
    return {
      items,
      datatype:
        items[0]?.datatype ??
        resolveOutputDatatype(registry, edge.sourceHandle, source.data) ??
        null,
    };
  }, [
    canvasId,
    config,
    id,
    llmHistories,
    reactFlow,
    registry,
    textEditorHistories,
  ]);

  const incoming = resolveIncoming();
  const selected = applyReduceSelector(incoming.items, { kind: selector, n });
  const materialized =
    arity === "one"
      ? selected[0]?.payload
      : selected.map((item) => item.payload);

  // Reduce is a pure function of its upstream collection and its selector, and
  // costs nothing to evaluate, so it publishes its pick as soon as it can
  // rather than waiting for a run. Without this a chain that ends in a viewer
  // (nothing downstream drives a cascade) would never produce anything.
  // Runs every render on purpose: `selected` is rebuilt each time, so there is
  // no dependency to key on; the equality guard is what stops the loop.
  React.useEffect(() => {
    if (
      reduceValuesEqual(data.value, materialized) &&
      data.datatype === incoming.datatype &&
      data.count === selected.length
    ) {
      return;
    }
    updateData({
      value: materialized,
      datatype: incoming.datatype,
      count: selected.length,
    });
  });

  const wiredSourceTitle = React.useMemo(() => {
    const edge = reactFlow
      .getEdges()
      .find(
        (candidate) =>
          candidate.target === id && candidate.targetHandle === config.inHandle
      );
    if (!edge) {
      return undefined;
    }
    const source = reactFlow.getNodes().find((node) => node.id === edge.source);
    return source ? getSourceLabel(source) : undefined;
  }, [config.inHandle, id, reactFlow]);

  const itemCountLabel = `${incoming.items.length} item${
    incoming.items.length === 1 ? "" : "s"
  }`;
  const wiredValue = isWired ? (wiredSourceTitle ?? itemCountLabel) : undefined;

  const handleRun = React.useCallback(async (): Promise<NodeRunOutcome> => {
    const resolved = resolveIncoming();
    const picked = applyReduceSelector(resolved.items, {
      kind: readReduceSelectorKind(data.selector),
      n: readN(data.n),
    });
    if (picked.length === 0) {
      return { ok: false, error: "The selector matched no items" };
    }
    const value =
      reduceSelectorArity(readReduceSelectorKind(data.selector)) === "one"
        ? picked[0]?.payload
        : picked.map((item) => item.payload);
    updateData({
      value,
      datatype: resolved.datatype,
      count: picked.length,
    });
    recordFlowRun({
      nodeId: id,
      kind: "reduce",
      ranAt: Date.now(),
      payload: "",
    });
    return { ok: true };
  }, [data.n, data.selector, id, resolveIncoming, updateData]);

  useRegisterNodeRunner(id, handleRun);

  const naming = useNodeName(id, "reduce", data).titleProps;
  const outSocket = useOutputSocket(config.outHandle, data);

  return (
    <Node className="w-72" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status
          hint="Picks items out of an upstream node's history."
          label={nodeState === "complete" ? "COMPLETE" : ""}
        />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section>
        <Node.Row
          binding="wired"
          emptyHint="Wire a node that keeps a history."
          handleId={config.inHandle}
          label="Collection"
          required
          shape="hexagon"
          socketState={socketStateForRow({ isRunning: false, isWired })}
          subtype="polymorphic"
          wiredValue={wiredValue}
        />
      </Node.Section>

      <Node.Section className="nodrag nopan">
        <div>
          <p className="mb-1.5 text-meta text-muted-foreground">Selector</p>
          <Select
            onValueChange={(value) =>
              history.record(
                "Change selector",
                () => updateData({ selector: readReduceSelectorKind(value) }),
                { scope: fieldScope(id, ["selector"]) }
              )
            }
            value={selector}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {REDUCE_SELECTOR_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {SELECTOR_LABELS[kind]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {selector === "at" || selector === "newestN" ? (
          <div>
            <p className="mb-1.5 text-meta text-muted-foreground">
              {selector === "at" ? "Ordinal" : "Count"}
            </p>
            <input
              className="h-(--node-row-line) w-full rounded-field border border-input/80 px-3 font-mono text-sm"
              min={0}
              onChange={(event) => {
                const next = Number.parseInt(event.target.value, 10) || 0;
                history.record("Change count", () => updateData({ n: next }), {
                  scope: fieldScope(id, ["n"]),
                  coalesceKey: `${id}:n`,
                });
              }}
              type="number"
              value={n}
            />
          </div>
        ) : null}
        <div>
          <p className="mb-1.5 text-meta text-muted-foreground">Resolved</p>
          <span className="font-mono text-muted-foreground text-sm">
            {incoming.items.length} in → {selected.length} out
          </span>
        </div>
      </Node.Section>

      <Node.Section>
        <Node.OutputRow
          {...outSocket}
          handleId={config.outHandle}
          label={arity === "one" ? "Item" : "Items"}
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWiredCount > 0,
          })}
        />
      </Node.Section>
    </Node>
  );
}
