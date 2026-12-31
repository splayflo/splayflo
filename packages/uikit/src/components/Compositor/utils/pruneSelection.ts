import type {
  CompositionScene,
  CompositorSelection,
} from "@/components/Compositor/types";

export function pruneSelection(
  selection: CompositorSelection,
  scene: CompositionScene
): CompositorSelection {
  const layerIds = selection.layerIds.filter((id) =>
    scene.layers.some((layer) => layer.id === id)
  );
  const markIds = selection.markIds.filter((id) =>
    scene.marks.some((mark) => mark.id === id)
  );
  return layerIds.length === selection.layerIds.length &&
    markIds.length === selection.markIds.length
    ? selection
    : { layerIds, markIds };
}
