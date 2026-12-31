import type { NodeProps, NodeTypes } from "@xyflow/react";
import { object3dNameSource } from "@/nodes/nameSources/object3dNameSource";
import type { FlowNodeSpec } from "@/registry/types";
import { OBJECT3D_KIND, OBJECT3D_MESSAGES } from "./constants";
import { createObject3dNodeState } from "./createObject3dNodeState";
import { Object3dNode } from "./Object3dNode";
import type { Object3dNodeConfig, Object3dNodeState } from "./types";

const UNDOABLE_DATA_KEYS = [
  "view",
  "look",
] satisfies readonly (keyof Object3dNodeState)[];

const LOCAL_DATA_KEYS = [
  "viewRender",
  "viewRenderKey",
  "viewNotes",
  "viewCrop",
] satisfies readonly (keyof Object3dNodeState)[];

/** A 3D model file a person brings onto the canvas, drawn and turned on its card as Model View draws one. */
export function createObject3dNodeDefinition(
  config: Object3dNodeConfig
): FlowNodeSpec<Object3dNodeState, "object3d"> & {
  component: NodeTypes[string];
} {
  function BoundObject3dNode(props: NodeProps) {
    return (
      <Object3dNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: OBJECT3D_KIND,
    title: OBJECT3D_MESSAGES.title,
    defaultPosition: { x: -360, y: 300 },
    createState: createObject3dNodeState,
    inputs: [],
    outputs: [config.viewOutHandle, config.modelOutHandle],
    nameSource: object3dNameSource,
    undoableDataKeys: UNDOABLE_DATA_KEYS,
    localDataKeys: LOCAL_DATA_KEYS,
    objectHistories: () => [{ name: "view", dataKeys: ["view", "look"] }],
    component: BoundObject3dNode,
  };
}
