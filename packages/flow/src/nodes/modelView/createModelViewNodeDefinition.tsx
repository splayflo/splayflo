import type { NodeProps, NodeTypes } from "@xyflow/react";
import type { FlowNodeSpec } from "@/registry/types";
import { MODEL_VIEW_KIND, MODEL_VIEW_MESSAGES } from "./constants";
import { createModelViewNodeState } from "./createModelViewNodeState";
import { ModelViewNode } from "./ModelViewNode";
import type { ModelViewNodeConfig, ModelViewNodeState } from "./types";

const UNDOABLE_DATA_KEYS = [
  "view",
  "look",
] satisfies readonly (keyof ModelViewNodeState)[];

const LOCAL_DATA_KEYS = [
  "model",
  "viewRender",
  "viewRenderKey",
  "viewNotes",
  "viewCrop",
] satisfies readonly (keyof ModelViewNodeState)[];

export function createModelViewNodeDefinition(
  config: ModelViewNodeConfig
): FlowNodeSpec<ModelViewNodeState, "modelView"> & {
  component: NodeTypes[string];
} {
  function BoundModelViewNode(props: NodeProps) {
    return (
      <ModelViewNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: MODEL_VIEW_KIND,
    title: MODEL_VIEW_MESSAGES.title,
    defaultPosition: { x: 360, y: 300 },
    createState: createModelViewNodeState,
    inputs: [config.inHandle],
    outputs: [config.outHandle, config.passHandle],
    requiredInputs: [config.inHandle],
    undoableDataKeys: UNDOABLE_DATA_KEYS,
    localDataKeys: LOCAL_DATA_KEYS,
    objectHistories: () => [{ name: "view", dataKeys: ["view", "look"] }],
    component: BoundModelViewNode,
  };
}
