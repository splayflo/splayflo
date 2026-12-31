import { DEFAULT_MODEL_LOOK, DEFAULT_MODEL_VIEW } from "@splayflo/uikit";
import { MODEL_VIEW_KIND } from "./constants";
import type { ModelViewNodeState } from "./types";

export function createModelViewNodeState(): ModelViewNodeState {
  return {
    kind: MODEL_VIEW_KIND,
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
