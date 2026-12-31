import { MESHY_T25_TRIANGLES } from "@splayflo/models/contracts/models/fal/meshyT25";
import type {
  MeshySettingsValues,
  Model3dSettingsValues,
} from "@splayflo/uikit";
import { TRIPO_DEFAULTS } from "./constants";

/** Every setting with fal's default (or the card's empty value) filled in, for the card to show. */
export function effectiveModel3dSettings(
  settings: Partial<Model3dSettingsValues>,
  meshy?: Partial<MeshySettingsValues>
): Model3dSettingsValues {
  return {
    object: settings.object ?? "",
    textured: settings.textured ?? false,
    mesh: settings.mesh ?? "triangles",
    faces: settings.faces ?? null,
    texture: settings.texture ?? "standard",
    pbr: settings.pbr ?? TRIPO_DEFAULTS.pbr,
    delight: settings.delight ?? TRIPO_DEFAULTS.delight,
    autoSize: settings.autoSize ?? TRIPO_DEFAULTS.autoSize,
    forwardAxis: settings.forwardAxis ?? null,
    uvMap: settings.uvMap ?? TRIPO_DEFAULTS.uvMap,
    ...(meshy === undefined
      ? {}
      : {
          targetPolycount: meshy.targetPolycount ?? MESHY_T25_TRIANGLES.default,
          shouldTexture: meshy.shouldTexture ?? true,
          textureModel: meshy.textureModel ?? "default",
          texturePrompt: meshy.texturePrompt ?? "",
          poseMode: meshy.poseMode ?? "",
        }),
  };
}
