import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { createImageTransitionNodeState } from "./createImageTransitionNodeState";
import { ImageTransitionNode } from "./ImageTransitionNode";
import type {
  ImageTransitionNodeConfig,
  ImageTransitionNodeState,
} from "./types";

export function createImageTransitionNodeDefinition(
  config: ImageTransitionNodeConfig
): FlowNodeSpec<ImageTransitionNodeState, "imageTransition"> & {
  component: NodeTypes[string];
} {
  function Bound(props: NodeProps) {
    return (
      <ImageTransitionNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }
  return {
    kind: "imageTransition",
    title: "Image Transition",
    defaultPosition: { x: -360, y: 300 },
    initialWidth: 380,
    initialHeight: 720,
    sizing: "hint",
    createState: createImageTransitionNodeState,
    inputs: [config.inHandle],
    requiredInputs: [config.inHandle],
    outputs: [config.outHandle, config.startFrameHandle, config.endFrameHandle],
    outputLabels: {
      [config.outHandle]: "Video",
      [config.startFrameHandle]: "Start frame",
      [config.endFrameHandle]: "End frame",
    },
    undoableDataKeys: ["scene"],
    localDataKeys: ["media", "renderKey", "frames", "framesKey"],
    objectHistories: () => [
      {
        name: "scene",
        dataKeys: ["scene"],
        sockets: [{ handle: config.inHandle, edgeDataKeys: [] }],
      },
    ],
    component: Bound,
  };
}
