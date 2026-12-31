import {
  MODEL_RENDER_SETUP_VERSION,
  type ModelLook,
  type ModelView,
} from "@splayflo/uikit";
import { fingerprintText } from "@/utils/fingerprintText";

/**
 * Names one View render from what changes its pixels: the model's file, the
 * angle and lens, the light and shading, and the render setup's version
 * (spec, "The View").
 */
export function modelViewKey(
  assetId: string,
  view: ModelView,
  look: ModelLook
): string {
  return fingerprintText(
    JSON.stringify({ setup: MODEL_RENDER_SETUP_VERSION, assetId, view, look })
  );
}
