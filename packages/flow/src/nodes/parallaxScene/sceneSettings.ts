import {
  readLayerSettings,
  readObjectSettings,
  type SceneLayerSettings,
  type SceneObjectSettings,
} from "@splayflo/uikit";

type WireSettings = {
  edgeId: string;
  settings: SceneLayerSettings | SceneObjectSettings;
};

/** Each socket's wire settings by edge id, as the card and `sceneFrame` read them. */
export function sceneSettings(
  layers: readonly WireSettings[],
  objects: readonly WireSettings[]
): {
  layers: Readonly<Record<string, SceneLayerSettings>>;
  objects: Readonly<Record<string, SceneObjectSettings>>;
} {
  return {
    layers: Object.fromEntries(
      layers.map((wire) => [wire.edgeId, readLayerSettings(wire.settings)])
    ),
    objects: Object.fromEntries(
      objects.map((wire) => [wire.edgeId, readObjectSettings(wire.settings)])
    ),
  };
}
