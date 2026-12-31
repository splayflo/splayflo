import type {
  CompositionAction,
  CompositionScene,
} from "@/components/Compositor/types";
import { readCompositionScene } from "./readCompositionScene";
import { reduceComposition } from "./reduceComposition";

/**
 * The only way a scene changes. Returns the same object when nothing changed
 * or when the result would not read back as a valid scene.
 */
export function applyCompositionAction(
  scene: CompositionScene,
  action: CompositionAction
): CompositionScene {
  const next = reduceComposition(scene, action);
  if (next === scene) {
    return scene;
  }
  return readCompositionScene(next) === undefined ? scene : next;
}
