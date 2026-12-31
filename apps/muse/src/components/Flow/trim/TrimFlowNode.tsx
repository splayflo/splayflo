import {
  fieldScope,
  mergeNodeDataPatch,
  NodeCloseButton,
  useAssetUrl,
  useCanvasHistory,
  useNodeName,
  usePublishNodeState,
  useUpdateNodeData,
} from "@splayflo/flow";
import { TRIM_IN, TrimCard, type TrimRange } from "@splayflo/uikit";
import {
  type NodeProps,
  useNodeConnections,
  useNodesData,
} from "@xyflow/react";
import { readTrimPlan } from "./readTrimPlan";
import { readTrimResult } from "./readTrimResult";
import { useTrimRun } from "./useTrimRun";

export function TrimFlowNode({ id, data, dragging }: NodeProps) {
  const edges = useNodeConnections({ handleType: "target" });
  const upstream = useNodesData(edges.map((edge) => edge.source));
  const wired = edges.some((edge) => edge.targetHandle === TRIM_IN);
  const { source, range, key } = readTrimPlan(data, edges, (sourceId) =>
    upstream.find((node) => node.id === sourceId)
  );
  const asset = useAssetUrl(source?.assetId);
  const run = useTrimRun(id, key);
  const result = readTrimResult(data);
  const current = Boolean(result && key && data.renderKey === key);
  const state = run.running
    ? "running"
    : current
      ? "complete"
      : wired
        ? "ready"
        : "idle";
  usePublishNodeState(id, state);
  const history = useCanvasHistory();
  const update = useUpdateNodeData(id, mergeNodeDataPatch);
  const naming = useNodeName(id, "trim", data, run.isOwner).titleProps;
  const input =
    source && asset.src
      ? { ...source, src: asset.src, durationSeconds: source.durationMs / 1000 }
      : undefined;
  const inputError =
    source && !asset.blobPending && !asset.hasBlob
      ? "The trim source could not be loaded."
      : null;

  function changeRange(next: TrimRange) {
    if (!run.isOwner()) {
      return;
    }
    history.record("Edit trim range", () => update({ trimRange: next }), {
      scope: fieldScope(id, ["trimRange"]),
      coalesceKey: `${id}:trimRange`,
    });
  }

  return (
    <TrimCard
      headerActions={<NodeCloseButton />}
      inputWired={wired}
      lifted={dragging}
      naming={naming}
      onRangeChange={changeRange}
      range={range}
      render={{
        state,
        canRun: run.writable && Boolean(input && key) && !current,
        stale: Boolean(result && !current),
        output: result
          ? { kind: result.kind, durationSeconds: result.durationMs / 1000 }
          : undefined,
        error: run.error ?? inputError,
        run: run.run,
        stop: run.stop,
      }}
      source={input}
    />
  );
}
