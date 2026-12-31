import {
  type Camera,
  Color,
  DirectionalLight,
  DoubleSide,
  Group,
  type Material,
  Mesh,
  MeshStandardMaterial,
  type Object3D,
  Scene,
  Texture,
  Vector3,
} from "three";
import { CLAY_COLOR, MODEL_LIGHTS } from "./constants";
import { createModelWires, type ModelWires } from "./createModelWires";
import { giveFlatNormals } from "./giveFlatNormals";
import { normalizeModel } from "./normalizeModel";
import type { ModelLight, ModelLook, ModelNote } from "./types";

type ColoredMaterial = Material & { color: Color; vertexColors: boolean };

const isColored = (material: Material): material is ColoredMaterial =>
  "color" in material && material.color instanceof Color;

const materialsOf = (mesh: Mesh): Material[] =>
  Array.isArray(mesh.material) ? mesh.material : [mesh.material];

/** Colors a mesh the way the stage shows it: vertex colors as colors, bare meshes as clay. */
function shade(mesh: Mesh): void {
  const hasColors = mesh.geometry.getAttribute("color") !== undefined;
  for (const material of materialsOf(mesh)) {
    if (!isColored(material)) {
      continue;
    }
    if (hasColors) {
      material.vertexColors = true;
    } else if (!("map" in material && material.map instanceof Texture)) {
      material.color.setHex(CLAY_COLOR);
    }
    material.needsUpdate = true;
  }
}

export type ModelScene = {
  scene: Scene;
  /** The normalized model alone, without its lights. */
  model: Object3D;
  /** The light and shading drawn now. */
  readonly look: ModelLook;
  /** What the stage says about the file (no normals: drawn faceted). */
  readonly notes: readonly ModelNote[];
  /** Changes the light or the shading in place: nothing is loaded again. */
  setLook: (look: ModelLook) => void;
  /** Turns a light that follows the camera, room and all, to where it looks from. Call before each draw. */
  aim: (camera: Camera) => void;
  /** Frees the model's geometry, materials and textures. */
  dispose: () => void;
};

/**
 * A light's directional lights, in one group: a light that turns with the
 * camera turns the group. Each points at the middle, where the model is.
 */
function rigLights(light: ModelLight): Group {
  const group = new Group();
  for (const entry of MODEL_LIGHTS[light].lights) {
    const directional = new DirectionalLight(entry.color, entry.intensity);
    directional.position.copy(new Vector3(...entry.direction).normalize());
    group.add(directional, directional.target);
  }
  return group;
}

/**
 * The one scene the card's live view and the View render both draw: the model,
 * normalized, under the chosen light rig, in the chosen shading. Textured
 * shows the file's textures, an untextured mesh in light gray clay and
 * per-vertex colors as colors; Clay draws every surface in that clay (its
 * details are the painter's, `createClayDetailPasses`); Wire draws the clay with
 * the file's polygon edges over it (`createModelWires`). One function, so what the
 * card shows and what Compose receives cannot drift. A mesh the file gives no
 * normals gets flat ones (`giveFlatNormals`), and the scene says so. Each light's room is
 * prefiltered on the renderer, so the painter sets it; this scene turns it.
 * The model sits centered on the origin (`normalizeModel`), where every light
 * points.
 */
export function buildModelScene(root: Object3D, look: ModelLook): ModelScene {
  const scene = new Scene();
  const model = normalizeModel(root);
  const originals = new Map<Mesh, Material | Material[]>();
  let faceted = false;
  model.traverse((object) => {
    if (object instanceof Mesh) {
      faceted = giveFlatNormals(object) || faceted;
      shade(object);
      originals.set(object, object.material);
    }
  });
  scene.add(model);
  const clay = new MeshStandardMaterial({
    color: CLAY_COLOR,
    roughness: 0.85,
    metalness: 0,
    side: DoubleSide,
  });
  // Wire's clay sits a hair behind its lines, so the edges never fight the faces.
  const wireClay = clay.clone();
  wireClay.polygonOffset = true;
  wireClay.polygonOffsetFactor = 1;
  wireClay.polygonOffsetUnits = 1;
  const keepsPolygons = root.userData.keepsPolygons === true;
  // Made the first time Wire is drawn: a big file has many edges to find.
  let wires: ModelWires | null = null;
  const surfaces = {
    clay,
    wire: wireClay,
  } satisfies Record<Exclude<ModelLook["shading"], "textured">, Material>;
  let current = look;
  let lights = rigLights(look.light);
  scene.add(lights);

  const dress = (next: ModelLook) => {
    if (next.shading === "wire") {
      wires ??= createModelWires(originals.keys(), keepsPolygons);
    }
    wires?.show(next.shading === "wire");
    for (const [mesh, original] of originals) {
      mesh.material =
        next.shading === "textured" ? original : surfaces[next.shading];
    }
  };
  dress(look);

  return {
    scene,
    model,
    get look() {
      return current;
    },
    get notes() {
      const notes: ModelNote[] = [];
      if (faceted) {
        notes.push("faceted");
      }
      if (current.shading === "wire" && wires !== null) {
        notes.push(...wires.notes);
      }
      return notes;
    },
    setLook(next) {
      if (next.light !== current.light) {
        scene.remove(lights);
        lights = rigLights(next.light);
        scene.add(lights);
      }
      current = next;
      dress(next);
    },
    aim(camera) {
      if (MODEL_LIGHTS[current.light].space === "camera") {
        lights.quaternion.copy(camera.quaternion);
        scene.environmentRotation.setFromQuaternion(camera.quaternion);
      } else {
        lights.quaternion.identity();
        scene.environmentRotation.set(0, 0, 0);
      }
    },
    dispose() {
      for (const [mesh, original] of originals) {
        mesh.geometry.dispose();
        for (const material of Array.isArray(original)
          ? original
          : [original]) {
          for (const value of Object.values(material)) {
            if (value instanceof Texture) {
              value.dispose();
            }
          }
          material.dispose();
        }
      }
      wires?.dispose();
      clay.dispose();
      wireClay.dispose();
    },
  };
}
