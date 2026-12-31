import { Node } from "@splayflo/uikit";
import { useNodeConnections } from "@xyflow/react";
import { NodeCloseButton } from "@/editor/components/NodeCloseButton/NodeCloseButton";
import { socketStateForRow } from "@/utils/socketStateForRow";
import { useNodeName } from "@/utils/useNodeName/useNodeName";
import { usePublishNodeState } from "@/utils/usePublishNodeState/usePublishNodeState";
import { mergeNodeDataPatch } from "@/utils/useUpdateNodeData/mergeNodeDataPatch";
import { useUpdateNodeData } from "@/utils/useUpdateNodeData/useUpdateNodeData";
import { getPickerNodeBadge } from "./getPickerNodeBadge";
import { getPickerNodeState } from "./getPickerNodeState";
import type { PickerNodeConfig } from "./types";

export function PickerNode<TValue>({
  id,
  data,
  dragging,
  config,
}: {
  id: string;
  data: Record<string, unknown>;
  dragging?: boolean;
  config: PickerNodeConfig<TValue>;
}) {
  const updateData = useUpdateNodeData(id, mergeNodeDataPatch);
  const isWired =
    useNodeConnections({ handleType: "source", handleId: config.outHandle })
      .length > 0;
  const value = config.getValue(data);
  const nodeState = getPickerNodeState(value);
  usePublishNodeState(id, nodeState);

  const naming = useNodeName(id, config.kind, data).titleProps;
  const helpText =
    typeof data.helpText === "string" ? data.helpText : undefined;

  return (
    <Node className="w-72" lifted={dragging} state={nodeState}>
      <Node.Header>
        <Node.Status hint={helpText} label={getPickerNodeBadge(nodeState)} />
        <Node.Title {...naming} />
        <Node.HeaderActions>
          <NodeCloseButton />
        </Node.HeaderActions>
      </Node.Header>

      <Node.Section className="nodrag nopan">
        {config.renderPicker({
          value,
          onChange: (next) => updateData(config.buildPatch(next)),
        })}
        <Node.OutputRow
          handleId={config.outHandle}
          label={config.outRowLabel}
          shape="circle"
          socketState={socketStateForRow({ isRunning: false, isWired })}
          subtype="text"
          typeHint={config.outRowTypeHint}
        />
      </Node.Section>
    </Node>
  );
}
