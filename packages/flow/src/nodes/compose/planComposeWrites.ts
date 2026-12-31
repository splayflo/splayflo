import type {
  CompositionAction,
  CompositionLayer,
  CompositionLayerSettings,
  CompositionScene,
} from "@splayflo/uikit";
import { deepValueEqual } from "@/canvasHistory/deepValueEqual";
import type { ComposeSceneFields } from "./types";

export type ComposeWrites = {
  /** Scene fields that changed, for node data. */
  data: Partial<ComposeSceneFields>;
  /** Edge id → the layer settings to store on that wire. */
  layers: Readonly<Record<string, CompositionLayerSettings>>;
  /** Edge ids of the layers the action removed. */
  removed: readonly string[];
  /** A layer moved in the stack: 1-based ranks, as `moveFaninEdge` takes them. */
  move: { from: number; to: number } | null;
};

const settingsOf = ({
  id: _id,
  ...settings
}: CompositionLayer): CompositionLayerSettings => settings;

/**
 * Where one editor action's changes go (spec, "Edits"): scene fields to node
 * data, changed layer settings to their wires, a reorder to the edges array,
 * a removed layer's wire deleted. `before` and `after` are
 * `applyCompositionAction`'s input and output.
 */
export function planComposeWrites(
  before: CompositionScene,
  after: CompositionScene,
  action: CompositionAction
): ComposeWrites {
  const changed = (key: keyof ComposeSceneFields) =>
    !deepValueEqual(before[key], after[key]);
  const data: Partial<ComposeSceneFields> = {
    ...(changed("frame") ? { frame: after.frame } : {}),
    ...(changed("background") ? { background: after.background } : {}),
    ...(changed("marks") ? { marks: after.marks } : {}),
    ...(changed("tagsShown") ? { tagsShown: after.tagsShown } : {}),
    ...(changed("sceneNote") ? { sceneNote: after.sceneNote } : {}),
  };
  const previous = new Map(before.layers.map((layer) => [layer.id, layer]));
  const layers: Record<string, CompositionLayerSettings> = {};
  for (const layer of after.layers) {
    const old = previous.get(layer.id);
    if (old && !deepValueEqual(settingsOf(old), settingsOf(layer))) {
      layers[layer.id] = settingsOf(layer);
    }
  }
  const kept = new Set(after.layers.map((layer) => layer.id));
  const removed = before.layers
    .filter((layer) => !kept.has(layer.id))
    .map((layer) => layer.id);
  let move: ComposeWrites["move"] = null;
  if (action.type === "layer.reorder") {
    const from = before.layers.findIndex((layer) => layer.id === action.id) + 1;
    const to = after.layers.findIndex((layer) => layer.id === action.id) + 1;
    move = from > 0 && to > 0 && from !== to ? { from, to } : null;
  }
  return { data, layers, removed, move };
}
