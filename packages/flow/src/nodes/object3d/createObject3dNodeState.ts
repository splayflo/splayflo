import { DEFAULT_MODEL_LOOK, DEFAULT_MODEL_VIEW } from "@splayflo/uikit";
import { OBJECT3D_KIND } from "./constants";
import type { Object3dNodeState } from "./types";

export function createObject3dNodeState(): Object3dNodeState {
  return {
    kind: OBJECT3D_KIND,
    name: "",
    nameCleared: false,
    view: { ...DEFAULT_MODEL_VIEW },
    look: { ...DEFAULT_MODEL_LOOK },
    model: null,
    viewRender: null,
    viewRenderKey: null,
    viewNotes: [],
    viewCrop: null,
  };
}
