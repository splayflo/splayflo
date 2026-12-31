import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { PARALLAX_SCENE_OBJECT } from "./constants";
import { createParallaxSceneNodeState } from "./createParallaxSceneNodeState";
import { ParallaxSceneNode } from "./ParallaxSceneNode";
import type { ParallaxSceneNodeConfig, ParallaxSceneNodeState } from "./types";

const PARALLAX_SCENE_UNDOABLE_DATA_KEYS = [
  "move",
  "depthConvention",
] as const satisfies readonly (keyof ParallaxSceneNodeState)[];

/** Publish the rendered video and its first and last frames. */
export function createParallaxSceneNodeDefinition(
  config: ParallaxSceneNodeConfig
): FlowNodeSpec<ParallaxSceneNodeState, "parallaxScene"> & {
  component: NodeTypes[string];
} {
  function BoundParallaxSceneNode(props: NodeProps) {
    return (
      <ParallaxSceneNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "parallaxScene",
    title: "Parallax Scene",
    defaultPosition: { x: -360, y: 300 },
    createState: createParallaxSceneNodeState,
    // The card's order: Scene · Depth map · Moving things.
    inputs: [config.layersHandle, config.depthHandle, config.objectsHandle],
    outputs: [config.outHandle, config.startFrameHandle, config.endFrameHandle],
    outputLabels: {
      [config.outHandle]: "Video",
      [config.startFrameHandle]: "Start frame",
      [config.endFrameHandle]: "End frame",
    },
    undoableDataKeys: PARALLAX_SCENE_UNDOABLE_DATA_KEYS,
    localDataKeys: ["media", "renderKey", "frames", "framesKey"],
    // Full screen's Cmd+Z: the move, the depth colors, and the wires into
    // Scene and Moving things with their settings. Both sockets list an old
    // scene's `parallaxRow`, which the first per-wire edit removes from every
    // wire, so that edit is still the scene's own step. Each is undoable on
    // the canvas too (`undoableDataKeys`, `UNDOABLE_EDGE_DATA_KEYS`).
    objectHistories: () => [
      {
        name: PARALLAX_SCENE_OBJECT,
        dataKeys: PARALLAX_SCENE_UNDOABLE_DATA_KEYS,
        sockets: [
          {
            handle: config.layersHandle,
            edgeDataKeys: ["parallaxLayer", "parallaxRow"],
          },
          {
            handle: config.objectsHandle,
            edgeDataKeys: ["parallaxObject", "parallaxRow"],
          },
        ],
      },
    ],
    component: BoundParallaxSceneNode,
  };
}
