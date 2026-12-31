import { MODEL_VIEW_MESSAGES } from "./constants";
import type { ModelRef } from "./types";

/** The file's type, as the Model input row shows it. */
export function modelFileLabel(model: ModelRef): string {
  return model.mime === "model/gltf-binary"
    ? MODEL_VIEW_MESSAGES.glb
    : MODEL_VIEW_MESSAGES.fbx;
}
