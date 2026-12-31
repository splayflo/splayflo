import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { CameraMoveNode } from "./CameraMoveNode";
import { CAMERA_MOVE_KIND } from "./constants";
import { createCameraMoveNodeState } from "./createCameraMoveNodeState";
import type { CameraMoveNodeConfig, CameraMoveNodeState } from "./types";

const CAMERA_MOVE_UNDOABLE_DATA_KEYS = [
  "camera",
  "length",
] as const satisfies readonly (keyof CameraMoveNodeState)[];

export function createCameraMoveNodeDefinition(
  config: CameraMoveNodeConfig
): FlowNodeSpec<CameraMoveNodeState, "cameraMove"> & {
  component: NodeTypes[string];
} {
  function BoundCameraMoveNode(props: NodeProps) {
    return (
      <CameraMoveNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: CAMERA_MOVE_KIND,
    title: "Camera Move",
    defaultPosition: { x: -360, y: 300 },
    createState: createCameraMoveNodeState,
    inputs: [config.imageHandle],
    outputs: [config.textOutHandle],
    undoableDataKeys: CAMERA_MOVE_UNDOABLE_DATA_KEYS,
    component: BoundCameraMoveNode,
  };
}
