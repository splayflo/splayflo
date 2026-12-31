import {
  type Object3D,
  type PerspectiveCamera,
  PMREMGenerator,
  type Texture,
  type WebGLRenderer,
} from "three";
import type { ModelScene } from "./buildModelScene";
import { MODEL_ENVIRONMENT_BLUR, MODEL_LIGHTS } from "./constants";
import {
  type ClayDetailPasses,
  createClayDetailPasses,
} from "./createClayDetailPasses";
import { createModelEnvironment } from "./createModelEnvironment";
import { disposeModelEnvironment } from "./disposeModelEnvironment";
import type { ModelLight } from "./types";

export type ModelPainter = {
  /**
   * Draws a model scene from a camera in its look. `overlay` is part of the
   * scene that is not the model (the live view's floor): Clay's details are
   * worked on the model alone, and the overlay is drawn after.
   */
  paint: (
    model: ModelScene,
    camera: PerspectiveCamera,
    overlay?: Object3D
  ) => void;
  dispose: () => void;
};

/**
 * What draws a model scene on one renderer, for the live view and the View
 * alike: each light's room (`createModelEnvironment`), prefiltered the first
 * time that light is drawn and kept, turned with the camera by the model
 * scene, and Clay's detail passes, made the first time Clay is drawn with a
 * detail on.
 */
export function createModelPainter(renderer: WebGLRenderer): ModelPainter {
  const rooms = new Map<ModelLight, Texture>();
  let details: ClayDetailPasses | null = null;

  const roomFor = (light: ModelLight): Texture => {
    const kept = rooms.get(light);
    if (kept !== undefined) {
      return kept;
    }
    const prefilter = new PMREMGenerator(renderer);
    const room = createModelEnvironment(MODEL_LIGHTS[light].environment);
    const texture = prefilter.fromScene(room, MODEL_ENVIRONMENT_BLUR).texture;
    disposeModelEnvironment(room);
    prefilter.dispose();
    rooms.set(light, texture);
    return texture;
  };

  return {
    paint(model, camera, overlay) {
      model.scene.environment = roomFor(model.look.light);
      model.aim(camera);
      const { shading, cavity, occlusion } = model.look;
      if (shading !== "clay" || !(cavity || occlusion)) {
        renderer.render(model.scene, camera);
        return;
      }
      details ??= createClayDetailPasses(renderer);
      details.paint(model, camera, overlay, { cavity, occlusion });
    },
    dispose() {
      for (const texture of rooms.values()) {
        texture.dispose();
      }
      rooms.clear();
      details?.dispose();
    },
  };
}
