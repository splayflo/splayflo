import { MARK_PATCH_KEYS } from "@/components/Compositor/constants";
import type {
  CompositionAction,
  CompositionScene,
} from "@/components/Compositor/types";
import { jsonEqual } from "./jsonEqual";
import { readCompositionMark } from "./readCompositionMark";
import { reorderById } from "./reorderById";
import { rescaleForFrame } from "./rescaleForFrame";
import { translateMark } from "./translateMark";

/** The edit itself, unvalidated. Same object means "nothing changed". */
export function reduceComposition(
  scene: CompositionScene,
  action: CompositionAction
): CompositionScene {
  switch (action.type) {
    case "layer.update": {
      const current = scene.layers.find((layer) => layer.id === action.id);
      if (!current) {
        return scene;
      }
      const merged = { ...current, ...action.patch, id: current.id };
      if (jsonEqual(merged, current)) {
        return scene;
      }
      return {
        ...scene,
        layers: scene.layers.map((layer) =>
          layer === current ? merged : layer
        ),
      };
    }
    case "layer.reorder": {
      const layers = reorderById(scene.layers, action.id, action.toIndex);
      return layers ? { ...scene, layers } : scene;
    }
    case "mark.add": {
      const taken =
        scene.layers.some((layer) => layer.id === action.mark.id) ||
        scene.marks.some((mark) => mark.id === action.mark.id);
      // One more than the largest so far: numbers follow the order marks were
      // added, whatever the incoming mark carries.
      const added =
        Math.max(0, ...scene.marks.map((mark) => mark.added ?? 0)) + 1;
      return taken
        ? scene
        : { ...scene, marks: [...scene.marks, { ...action.mark, added }] };
    }
    case "mark.update": {
      const current = scene.marks.find((mark) => mark.id === action.id);
      if (!current) {
        return scene;
      }
      const allowed: readonly string[] = MARK_PATCH_KEYS[current.kind];
      if (Object.keys(action.patch).some((key) => !allowed.includes(key))) {
        return scene;
      }
      const merged = readCompositionMark({ ...current, ...action.patch });
      if (!merged || jsonEqual(merged, current)) {
        return scene;
      }
      return {
        ...scene,
        marks: scene.marks.map((mark) => (mark === current ? merged : mark)),
      };
    }
    case "marks.style": {
      let changed = false;
      const marks = scene.marks.map((mark) => {
        if (!action.ids.includes(mark.id)) {
          return mark;
        }
        const patch =
          mark.kind === "text"
            ? action.patch.color === undefined
              ? {}
              : { color: action.patch.color }
            : action.patch;
        const merged = readCompositionMark({ ...mark, ...patch });
        if (!merged || jsonEqual(merged, mark)) {
          return mark;
        }
        changed = true;
        return merged;
      });
      return changed ? { ...scene, marks } : scene;
    }
    case "mark.reorder": {
      const marks = reorderById(scene.marks, action.id, action.toIndex);
      return marks ? { ...scene, marks } : scene;
    }
    case "move": {
      if (action.dx === 0 && action.dy === 0) {
        return scene;
      }
      let changed = false;
      const layers = scene.layers.map((layer) => {
        if (!action.layerIds.includes(layer.id)) {
          return layer;
        }
        changed = true;
        return { ...layer, x: layer.x + action.dx, y: layer.y + action.dy };
      });
      const marks = scene.marks.map((mark) => {
        if (!action.markIds.includes(mark.id)) {
          return mark;
        }
        changed = true;
        return translateMark(mark, action.dx, action.dy);
      });
      return changed ? { ...scene, layers, marks } : scene;
    }
    case "remove": {
      const layers = scene.layers.filter(
        (layer) => !action.layerIds.includes(layer.id)
      );
      const marks = scene.marks.filter(
        (mark) => !action.markIds.includes(mark.id)
      );
      return layers.length === scene.layers.length &&
        marks.length === scene.marks.length
        ? scene
        : { ...scene, layers, marks };
    }
    case "frame.set":
      return action.frame === scene.frame
        ? scene
        : rescaleForFrame(scene, action.frame);
    default: {
      const merged = { ...scene, ...action.patch };
      return jsonEqual(merged, scene) ? scene : merged;
    }
  }
}
