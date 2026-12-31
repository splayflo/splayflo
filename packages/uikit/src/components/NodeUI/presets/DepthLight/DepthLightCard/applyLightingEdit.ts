import type {
  DepthLighting,
  DepthLightKey,
  DepthLightMoment,
  DepthLightScene,
  DepthLightVideo,
} from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import type { AutoLightSettings } from "@/components/NodeUI/presets/DepthLight/utils/autoLightSettings";

export type LightingEdit =
  | { kind: "key"; moment: DepthLightMoment; patch: Partial<DepthLightKey> }
  | { kind: "scene"; patch: Partial<DepthLightScene> }
  | { kind: "video"; patch: Partial<DepthLightVideo> }
  | { kind: "auto"; moment: DepthLightMoment; auto: AutoLightSettings };

/**
 * The lighting after one edit. A Start edit leaves End alone and the other way
 * round; Auto writes the shown moment's light and the scene's range and
 * thickness and keeps the moment's color.
 */
export function applyLightingEdit(
  base: DepthLighting,
  edit: LightingEdit
): DepthLighting {
  switch (edit.kind) {
    case "key":
      return {
        ...base,
        [edit.moment]: { ...base[edit.moment], ...edit.patch },
      };
    case "scene":
      return { ...base, scene: { ...base.scene, ...edit.patch } };
    case "video":
      return { ...base, video: { ...base.video, ...edit.patch } };
    case "auto": {
      const { range, thickness, ...light } = edit.auto;
      return {
        ...base,
        [edit.moment]: { ...base[edit.moment], ...light },
        scene: { ...base.scene, range, thickness },
      };
    }
    default:
      return base;
  }
}
