import {
  BackSide,
  BufferAttribute,
  Color,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  Vector3,
} from "three";
import { MODEL_ENVIRONMENT_ROOM } from "./constants";
import type { ModelEnvironment } from "./types";

/**
 * A light's room as a scene for three's PMREMGenerator to prefilter: a sphere
 * of walls seen from inside, shading from the sky color overhead through the
 * horizon to the ground underfoot, and each glowing panel hung facing the
 * middle. Everything glows by itself (no lights), brighter than white where a
 * panel is strong, so the prefiltered room lights the model the way a studio's
 * softboxes would. The caller disposes the scene's geometry and materials
 * (`disposeModelEnvironment`) once it is prefiltered.
 */
export function createModelEnvironment(environment: ModelEnvironment): Scene {
  const { radius, panelDistance } = MODEL_ENVIRONMENT_ROOM;
  const scene = new Scene();

  const walls = new SphereGeometry(radius, 64, 32);
  const sky = new Color(environment.sky).multiplyScalar(environment.walls);
  const horizon = new Color(environment.horizon).multiplyScalar(
    environment.walls
  );
  const ground = new Color(environment.ground).multiplyScalar(
    environment.walls
  );
  const positions = walls.getAttribute("position");
  const colors = new Float32Array(positions.count * 3);
  const color = new Color();
  for (let index = 0; index < positions.count; index += 1) {
    const height = positions.getY(index) / radius;
    color.lerpColors(horizon, height >= 0 ? sky : ground, Math.abs(height));
    colors.set([color.r, color.g, color.b], index * 3);
  }
  walls.setAttribute("color", new BufferAttribute(colors, 3));
  scene.add(
    new Mesh(
      walls,
      new MeshBasicMaterial({ vertexColors: true, side: BackSide })
    )
  );

  for (const panel of environment.panels) {
    const mesh = new Mesh(
      new PlaneGeometry(panel.width, panel.height),
      new MeshBasicMaterial({
        color: new Color(panel.color).multiplyScalar(panel.intensity),
        side: DoubleSide,
      })
    );
    mesh.position
      .copy(new Vector3(...panel.direction).normalize())
      .multiplyScalar(panelDistance);
    mesh.lookAt(0, 0, 0);
    scene.add(mesh);
  }
  return scene;
}
