import type { NodeProps, NodeTypes } from "@xyflow/react";
import { toMediaRef } from "@/assets/toMediaRef";
import type { FlowNodeSpec } from "@/registry/types";
import {
  MODEL3D_KIND,
  MODEL3D_MESSAGES,
  MODEL3D_MODEL_REFS,
  MODEL3D_PROMPT_IN,
} from "./constants";
import { createModel3dNodeState } from "./createModel3dNodeState";
import { Model3dNode } from "./Model3dNode";
import { readModel3dData } from "./readModel3dData";
import type { Model3dNodeConfig, Model3dNodeState } from "./types";

const UNDOABLE_DATA_KEYS = [
  "modelRef",
  "settings",
  "meshySettings",
] satisfies readonly (keyof Model3dNodeState)[];

const LOCAL_DATA_KEYS = ["media"] satisfies readonly (keyof Model3dNodeState)[];

export function createModel3dNodeDefinition(
  config: Model3dNodeConfig
): FlowNodeSpec<Model3dNodeState, "model3d"> & {
  component: NodeTypes[string];
} {
  function BoundModel3dNode(props: NodeProps) {
    return (
      <Model3dNode
        config={config}
        data={props.data}
        dragging={props.dragging}
        id={props.id}
      />
    );
  }

  return {
    kind: MODEL3D_KIND,
    title: MODEL3D_MESSAGES.title,
    defaultPosition: { x: 360, y: 300 },
    createState: createModel3dNodeState,
    inputs: [config.inHandle, MODEL3D_PROMPT_IN],
    outputs: [config.outHandle],
    requiredInputs: [config.inHandle, MODEL3D_PROMPT_IN],
    // A held model skips generation. The prompt wire only feeds SAM.
    isExcludedInput: (edge, targetData) =>
      toMediaRef(targetData?.media)?.kind === "model" ||
      (edge.targetHandle !== config.inHandle &&
        (edge.targetHandle !== MODEL3D_PROMPT_IN ||
          readModel3dData(targetData ?? {}).modelRef !==
            MODEL3D_MODEL_REFS.sam)),
    undoableDataKeys: UNDOABLE_DATA_KEYS,
    localDataKeys: LOCAL_DATA_KEYS,
    // The modality `Model3dNode` gives `useLlmHistory`.
    llmHistoryModality: "model",
    component: BoundModel3dNode,
  };
}
