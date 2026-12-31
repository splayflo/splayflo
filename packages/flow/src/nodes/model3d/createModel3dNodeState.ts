import { MODEL3D_KIND, MODEL3D_MODEL_REFS } from "./constants";
import type { Model3dNodeState } from "./types";

export function createModel3dNodeState(): Model3dNodeState {
  return {
    kind: MODEL3D_KIND,
    name: "",
    nameCleared: false,
    modelRef: MODEL3D_MODEL_REFS.sam,
    settings: {},
    meshySettings: {},
    media: null,
  };
}
