import {
  Node,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@splayflo/uikit";
import {
  useNodeConnections,
  useNodesData,
  useReactFlow,
  useStore,
} from "@xyflow/react";
import * as React from "react";
import { useCanvasHistory } from "@/canvasHistory/CanvasHistoryContext";
import { fieldScope, STRUCTURE_SCOPE } from "@/canvasHistory/scopePresets";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { DATATYPE_SOCKETS } from "@/registry/datatypeSockets.constants";
import { $flowLlmCompletions } from "@/stores/flowLlmCompletions";
import type { NodeRunOutcome } from "@/stores/flowNodeRunners";
import { $flowRuns, recordFlowRun } from "@/stores/flowRuns";
import { isRecord } from "@/utils/isRecord";
import { moveFaninEdge } from "@/utils/moveFaninEdge/moveFaninEdge";
import { pickRecordKeys } from "@/utils/pickRecordKeys";
import { shallowEqualRecords } from "@/utils/shallowEqualRecords";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { useStoreSlice } from "@/utils/useStoreSlice/useStoreSlice";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { MERGE_SEPARATOR_KINDS, MERGE_SEPARATOR_LABELS } from "./constants";
import { getMergeNodeState } from "./getMergeNodeState";
import { joinMergeParts } from "./joinMergeParts";
import { mergeSeparatorText } from "./mergeSeparatorText";
import { mergeWires } from "./mergeWires";
import { mergeWiresEqual } from "./mergeWiresEqual";
import { readMergeSeparator } from "./readMergeSeparator";
import { resolveMergeParts } from "./resolveMergeParts";
import type { MergeNodeConfig, MergePart } from "./types";

const text = (value: unknown): string =>
  typeof value === "string" ? value : "";

function skippedNotice(parts: readonly MergePart[]): string | null {
  const looping = parts.filter((part) => part.skipped === "loop").length;
  const wrongType = parts.filter((part) => part.skipped === "datatype").length;
  const notices: string[] = [];
  if (wrongType > 0) {
    notices.push(
      `${wrongType} input${wrongType === 1 ? " is" : "s are"} not text`
    );
  }
  if (looping > 0) {
    notices.push(
      `${looping} input${looping === 1 ? "" : "s"} would loop back into this node`
    );
  }
  return notices.length === 0 ? null : notices.join(" · ");
}

export function MergeNode({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: MergeNodeConfig;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const history = useCanvasHistory();

  // Ranked from the edges array, never from useNodeConnections: connection
  // lookup order is not canvas order, and the number on the wire must match the
  // number in the roster. The equality function keeps unrelated edge-state
  // rewrites from re-rendering this node.
  const wires = useStore(
    (store) =>
      mergeWires(store.edges, id, config.inHandle, (nodeId) =>
        store.nodeLookup.has(nodeId)
      ),
    mergeWiresEqual
  );

  const sourceIds = React.useMemo(
    () => [...new Set(wires.map((wire) => wire.source))],
    [wires]
  );

  // Node data, not a store: a text editor's committed text lives on its node.
  const sourceNodes = useNodesData(sourceIds);
  const sources = React.useMemo(
    () =>
      sourceNodes.flatMap((node) =>
        isRecord(node.data)
          ? [{ id: node.id, type: node.type, data: node.data }]
          : []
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

  const outWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;

  const separator = readMergeSeparator(data.separator);
  const customSeparator = text(data.customSeparator);
  const separatorText = mergeSeparatorText(separator, customSeparator);

  const parts = resolveMergeParts({
    wires,
    sources,
    runs,
    completions,
    resolveSourcePayload: config.resolveSourcePayload,
    resolveDatatype: config.resolveDatatype,
    handleDatatypes: config.handleDatatypes,
  });

  const value = joinMergeParts(
    parts.map((part) => part.text),
    separatorText
  );
  const datatype = value === "" ? null : "markdown";

  const nodeState = getMergeNodeState({
    wiredCount: wires.length,
    hasValue: value !== "",
  });
  usePublishNodeState(id, nodeState);

  // Merge is a pure function of its inputs and costs nothing, so it publishes
  // without waiting for a run.
  // Runs every render on purpose; the equality guard is what stops the
  // setNodes -> re-render -> effect loop.
  React.useEffect(() => {
    if (data.value === value && data.datatype === datatype) {
      return;
    }
    updateData({ value, datatype });
  });

  // The runner re-reads the canvas rather than closing over the render values:
  // in a cascade two runners execute back-to-back with no re-render between.
  const handleRun = React.useCallback(async (): Promise<NodeRunOutcome> => {
    const edges = reactFlow.getEdges();
    const nodes = reactFlow.getNodes();
    const liveIds = new Set(nodes.map((node) => node.id));
    const mergeNode = nodes.find((node) => node.id === id);
    const mergeData =
      mergeNode && isRecord(mergeNode.data) ? mergeNode.data : {};
    const freshSeparator = readMergeSeparator(mergeData.separator);
    const freshSeparatorText = mergeSeparatorText(
      freshSeparator,
      text(mergeData.customSeparator)
    );
    const freshWires = mergeWires(edges, id, config.inHandle, (nodeId) =>
      liveIds.has(nodeId)
    );
    const freshParts = resolveMergeParts({
      wires: freshWires,
      sources: nodes.flatMap((node) =>
        isRecord(node.data)
          ? [{ id: node.id, type: node.type, data: node.data }]
          : []
      ),
      runs: $flowRuns.get(),
      completions: $flowLlmCompletions.get(),
      resolveSourcePayload: config.resolveSourcePayload,
      resolveDatatype: config.resolveDatatype,
      handleDatatypes: config.handleDatatypes,
    });
    const freshValue = joinMergeParts(
      freshParts.map((part) => part.text),
      freshSeparatorText
    );
    if (freshValue === "") {
      return { ok: false, error: "No input has produced text yet" };
    }
    updateData({ value: freshValue, datatype: "markdown" });
    recordFlowRun({
      nodeId: id,
      kind: "merge",
      ranAt: Date.now(),
      payload: "",
    });
    return { ok: true };
  }, [config, id, reactFlow, updateData]);

  useRegisterNodeRunner(id, handleRun);

  const roster = parts.map((part) => ({
    edgeId: part.edgeId,
    index: part.index,
    label: part.label,
    datatype: part.datatype === "" ? "unknown" : part.datatype,
  }));

  const reorderInputWire = React.useCallback(
    (from: number, to: number) => {
      history.record(
        "Reorder input",
        () => {
          reactFlow.setEdges((edges) => [
            // The spread is the `readonly E[]` to React Flow `Edge[]` hop, so
            // it drops the identity return `moveFaninEdge` gives for a no-op.
            ...moveFaninEdge(
              edges,
              id,
              config.inHandle,
              (nodeId) => reactFlow.getNode(nodeId) !== undefined,
              from,
              to
            ),
          ]);
        },
        { scope: STRUCTURE_SCOPE }
      );
    },
    [config.inHandle, history, id, reactFlow]
  );

  const detachInputWire = React.useCallback(
    (edgeId: string) => {
      // Returned, not voided: `deleteElements` runs `onBeforeDelete` first,
      // so the edge is still there when this callback returns. The step
      // stays open until the promise settles.
      history.record(
        "Detach input",
        () => reactFlow.deleteElements({ edges: [{ id: edgeId }] }),
        { scope: STRUCTURE_SCOPE }
      );
    },
    [history, reactFlow]
  );

  const notice = skippedNotice(parts);
  const naming = useNodeName(id, "merge", data).titleProps;

  return (
    <Node className="w-72" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status
          hint="Joins the wired texts, in wire order, with the chosen separator."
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
          emptyHint="Wire two or more text sources — subject, action, style."
          faninInputs={roster}
          handleId={config.inHandle}
          label="Inputs"
          onFaninDetach={detachInputWire}
          onFaninReorder={reorderInputWire}
          required
          shape="circle"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: wires.length > 0,
          })}
          subtype="text"
          wiredCount={wires.length}
        />
      </Node.Section>

      <Node.Section className="nodrag nopan">
        <div>
          <p className="mb-1.5 text-meta text-muted-foreground">Separator</p>
          <Select
            onValueChange={(next) =>
              history.record(
                "Change separator",
                () => updateData({ separator: readMergeSeparator(next) }),
                { scope: fieldScope(id, ["separator"]) }
              )
            }
            value={separator}
          >
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {MERGE_SEPARATOR_KINDS.map((kind) => (
                <SelectItem key={kind} value={kind}>
                  {MERGE_SEPARATOR_LABELS[kind]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {separator === "custom" ? (
          <div>
            <label
              className="mb-1.5 block text-meta text-muted-foreground"
              htmlFor={`${id}-custom-separator`}
            >
              Custom separator
            </label>
            <input
              className="h-(--node-row-line) w-full rounded-field border border-input/80 px-3 font-mono text-sm"
              id={`${id}-custom-separator`}
              onChange={(event) => {
                const next = event.target.value;
                history.record(
                  "Change separator",
                  () => updateData({ customSeparator: next }),
                  {
                    scope: fieldScope(id, ["customSeparator"]),
                    coalesceKey: `${id}:customSeparator`,
                  }
                );
              }}
              type="text"
              value={customSeparator}
            />
          </div>
        ) : null}
      </Node.Section>

      {notice === null ? null : (
        <Node.Section className="pt-0">
          <Node.StatusPanel tone="warning">{notice}</Node.StatusPanel>
        </Node.Section>
      )}

      <Node.Section>
        <Node.OutputRow
          {...DATATYPE_SOCKETS.markdown}
          handleId={config.outHandle}
          label="Text"
          socketState={socketStateForRow({
            isRunning: false,
            isWired: outWired,
          })}
        />
      </Node.Section>
    </Node>
  );
}
