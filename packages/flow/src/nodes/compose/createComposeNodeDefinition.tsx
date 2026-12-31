import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { ComposeNode } from "./ComposeNode";
import { composeObjectParts } from "./composeObjectParts";
import { COMPOSE_OUTPUT_LABELS, COMPOSE_SCENE_KEYS } from "./constants";
import { createComposeNodeState } from "./createComposeNodeState";
import type { ComposeNodeConfig, ComposeNodeState } from "./types";

/** Keep the scene in undo history and the rendered image local to the editor. */
export function createComposeNodeDefinition(
  config: ComposeNodeConfig
): FlowNodeSpec<ComposeNodeState, "compose"> & {
  component: NodeTypes[string];
} {
  function BoundComposeNode(props: NodeProps) {
    return (
      <ComposeNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: "compose",
    title: "Compose",
    defaultPosition: { x: -360, y: 300 },
    createState: createComposeNodeState,
    inputs: [config.inHandle],
    outputs: [
      config.outHandle,
      config.cleanOutHandle,
      config.directionsOutHandle,
    ],
    outputLabels: {
      [config.outHandle]: COMPOSE_OUTPUT_LABELS.image,
      [config.cleanOutHandle]: COMPOSE_OUTPUT_LABELS.clean,
      [config.directionsOutHandle]: COMPOSE_OUTPUT_LABELS.directions,
    },
    undoableDataKeys: COMPOSE_SCENE_KEYS,
    localDataKeys: ["render", "renderKey"],
    // The editor's Cmd+Z: the scene's fields and the wires into compose-in
    // with their settings. Each is undoable on the canvas too.
    objectHistories: () => composeObjectParts(config.inHandle),
    component: BoundComposeNode,
  };
}
