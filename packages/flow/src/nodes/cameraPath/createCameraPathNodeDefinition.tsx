import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { CameraPathNode } from "./CameraPathNode";
import { createCameraPathNodeState } from "./createCameraPathNodeState";
import type { CameraPathNodeConfig, CameraPathNodeState } from "./types";

const CAMERA_PATH_UNDOABLE_DATA_KEYS = [
  "keyframes",
  "duration",
] as const satisfies readonly (keyof CameraPathNodeState)[];

export function createCameraPathNodeDefinition(
  config: CameraPathNodeConfig
): FlowNodeSpec<CameraPathNodeState, "cameraPath"> & {
  component: NodeTypes[string];
} {
  function BoundCameraPathNode(props: NodeProps) {
    return (
      <CameraPathNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "cameraPath",
    title: "Camera Path",
    defaultPosition: { x: -360, y: 300 },
    createState: createCameraPathNodeState,
    inputs: [config.imageHandle],
    outputs: [config.outHandle, config.textOutHandle],
    outputLabels: {
      [config.outHandle]: "Camera path",
      [config.textOutHandle]: "Camera directions",
    },
    undoableDataKeys: CAMERA_PATH_UNDOABLE_DATA_KEYS,
    component: BoundCameraPathNode,
  };
}
