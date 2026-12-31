import type {
  DepthLightAimDepths,
  DepthLightField,
  DepthLighting,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { autoLightSettings } from "./autoLightSettings";
import { depthAtPoint } from "./depthAtPoint";
import type { DepthLightPair } from "./loadDepthLightPair";
import { smoothedDepthField } from "./smoothedDepthField";
import { workedOutLighting } from "./workedOutLighting";

export type PreparedDepthLight = {
  lighting: DepthLighting;
  field: DepthLightField;
  aimDepths: DepthLightAimDepths;
};

/**
 * Everything the renderer needs from a loaded pair and the stored lighting:
 * the lighting itself (worked out when nothing is stored), the depth smoothed
 * by the scene's percent of the map's width, and the depth under each key's aim.
 */
export function prepareDepthLight(
  pair: DepthLightPair,
  stored: DepthLighting | null
): PreparedDepthLight {
  const lighting =
    stored ?? workedOutLighting(autoLightSettings(pair.raw, pair.luminance));
  const field = smoothedDepthField(pair.raw, lighting.scene.smoothing);
  return {
    lighting,
    field,
    aimDepths: {
      start: depthAtPoint(field, lighting.start.aim),
      end: depthAtPoint(field, lighting.end.aim),
    },
  };
}
