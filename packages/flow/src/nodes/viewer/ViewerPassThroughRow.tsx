import { Node } from "@splayflo/uikit";
import { useReactFlow } from "@xyflow/react";
import * as React from "react";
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
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useOutputSocket } from "@/utils/useOutputSocket/useOutputSocket";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { useRegisterNodeRunner } from "@/utils/useRegisterNodeRunner/useRegisterNodeRunner";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { getViewerNodeState } from "./viewerNodeDefinition";

type SourceNode = { id: string; data: Record<string, unknown> };

export type ViewerPassThroughConfig = {
  outHandle: string;
  /** The app's source resolver: what the wired output carries, as any
   *  consumer reads it. */
  resolveSourcePayload: (
    sourceNode: SourceNode,
    sourceHandle: string,
    runs: Record<string, FlowRunResult>,
    completions: Record<string, FlowLlmCompletion>
  ) => unknown;
};

/**
 * The viewer's Input row with its pass-through: an output on the row's right
 * edge that passes on what the wired output carries, its cursor, whatever the
 * card shows. A free node: the value is published from an effect as soon as
 * the source has one, and the runner stays for cascades that run back-to-back
 * before React re-renders this node.
 */
export function ViewerPassThroughRow({
  id,
  data,
  viewerDataHandle,
  passThrough,
  datatypeOf,
  source,
  sourceHandle,
  runs,
  completions,
  isWired,
  outWired,
  wiredValue,
}: {
  id: string;
  data: Record<string, unknown>;
  viewerDataHandle: string;
  passThrough: ViewerPassThroughConfig;
  datatypeOf: (
    source: SourceNode | null,
    sourceHandle: string
  ) => string | null;
  source: SourceNode | null;
  sourceHandle: string | null;
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
  isWired: boolean;
  outWired: boolean;
  /** The source's label, as the plain Input row shows it. */
  wiredValue: string;
}) {
  const reactFlow = useReactFlow();
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);

  const value =
    source && sourceHandle !== null
      ? passThrough.resolveSourcePayload(
          source,
          sourceHandle,
          runs,
          completions
        )
      : undefined;
  // Known while wired, before anything arrives: an image viewer's output is
  // an image socket from the start, and refuses a text-only input.
  const datatype =
    sourceHandle === null ? null : datatypeOf(source, sourceHandle);
  usePublishNodeState(
    id,
    getViewerNodeState(sourceHandle === null ? 0 : 1, value)
  );

  React.useEffect(() => {
    if (reduceValuesEqual(data.value, value) && data.datatype === datatype) {
      return;
    }
    updateData({ value, datatype });
  });

  const handleRun = React.useCallback(async (): Promise<NodeRunOutcome> => {
    const edge = reactFlow
      .getEdges()
      .find(
        (candidate) =>
          candidate.target === id && candidate.targetHandle === viewerDataHandle
      );
    const node = edge ? reactFlow.getNode(edge.source) : undefined;
    const live =
      node && isRecord(node.data) ? { id: node.id, data: node.data } : null;
    const handle = edge?.sourceHandle ?? null;
    const fresh =
      live && handle !== null
        ? passThrough.resolveSourcePayload(
            live,
            handle,
            $flowRuns.get(),
            $flowLlmCompletions.get()
          )
        : undefined;
    if (fresh === undefined || handle === null) {
      return { ok: false, error: "The input has produced nothing yet" };
    }
    updateData({ value: fresh, datatype: datatypeOf(live, handle) });
    recordFlowRun({
      nodeId: id,
      kind: "viewer",
      ranAt: Date.now(),
      payload: "",
    });
    return { ok: true };
  }, [datatypeOf, id, passThrough, reactFlow, updateData, viewerDataHandle]);

  useRegisterNodeRunner(id, handleRun);

  const outSocket = useOutputSocket(passThrough.outHandle, data);

  return (
    <Node.Row
      binding="wired"
      handleId={viewerDataHandle}
      label="Input"
      passThrough={{
        ...outSocket,
        handleId: passThrough.outHandle,
        socketState: socketStateForRow({ isRunning: false, isWired: outWired }),
      }}
      required
      shape="hexagon"
      socketState={socketStateForRow({ isRunning: false, isWired })}
      subtype="polymorphic"
      wiredValue={wiredValue}
    />
  );
}
