import {
  DEPTH_LIGHT_MAX_CARD_HEIGHT_PX,
  DEPTH_LIGHT_WIDTH_PX,
} from "@splayflo/uikit";
import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { createDepthLightNodeState } from "./createDepthLightNodeState";
import { DepthLightNode } from "./DepthLightNode";
import type { DepthLightNodeConfig, DepthLightNodeState } from "./types";
import { wireDepthLightFromDrag } from "./wireDepthLightFromDrag";

const DEPTH_LIGHT_UNDOABLE_DATA_KEYS = [
  "lighting",
  "depthConvention",
] as const satisfies readonly (keyof DepthLightNodeState)[];

/** Keep generated media and cached frames local to the editor. */
export function createDepthLightNodeDefinition(
  config: DepthLightNodeConfig
): FlowNodeSpec<DepthLightNodeState, "depthLight"> & {
  component: NodeTypes[string];
} {
  function BoundDepthLightNode(props: NodeProps) {
    return (
      <DepthLightNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "depthLight",
    title: "Depth Light",
    defaultPosition: { x: -360, y: 300 },
    initialWidth: DEPTH_LIGHT_WIDTH_PX,
    initialHeight: DEPTH_LIGHT_MAX_CARD_HEIGHT_PX,
    // The card hugs its content until the person resizes it, which writes
    // `cardFit: "manual"`.
    sizing: "hint",
    createState: createDepthLightNodeState,
    // The card's order: Picture · Depth map.
    inputs: [config.pictureHandle, config.depthHandle],
    outputs: [config.outHandle, config.startFrameHandle, config.endFrameHandle],
    outputLabels: {
      [config.outHandle]: "Video",
      [config.startFrameHandle]: "Start frame",
      [config.endFrameHandle]: "End frame",
    },
    undoableDataKeys: DEPTH_LIGHT_UNDOABLE_DATA_KEYS,
    localDataKeys: ["media", "renderKey", "frames", "framesKey"],
    wiresFromDrag: (drag) => wireDepthLightFromDrag(drag, config),
    component: BoundDepthLightNode,
  };
}
