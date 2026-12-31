import { Mesh, type Scene } from "three";

/** Frees a light's room once it is prefiltered: its geometry and its materials. */
export function disposeModelEnvironment(scene: Scene): void {
  scene.traverse((object) => {
    if (!(object instanceof Mesh)) {
      return;
    }
    object.geometry.dispose();
    for (const material of Array.isArray(object.material)
      ? object.material
      : [object.material]) {
      material.dispose();
    }
  });
}
