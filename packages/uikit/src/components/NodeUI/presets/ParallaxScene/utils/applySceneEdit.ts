import type {
  SceneEdit,
  SceneLayerSettings,
  SceneMove,
  SceneObjectSettings,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type SceneState = {
  move: SceneMove;
  settings: {
    layers: Readonly<Record<string, SceneLayerSettings>>;
    objects: Readonly<Record<string, SceneObjectSettings>>;
  };
};

/** An edit applied to plain state: what a story or a test host does with `onEdit`. */
export function applySceneEdit(state: SceneState, edit: SceneEdit): SceneState {
  if (edit.kind === "move") {
    return { ...state, move: edit.move };
  }
  if (edit.kind === "layer") {
    return {
      ...state,
      settings: {
        ...state.settings,
        layers: { ...state.settings.layers, [edit.key]: edit.layer },
      },
    };
  }
  return {
    ...state,
    settings: {
      ...state.settings,
      objects: { ...state.settings.objects, [edit.key]: edit.object },
    },
  };
}
