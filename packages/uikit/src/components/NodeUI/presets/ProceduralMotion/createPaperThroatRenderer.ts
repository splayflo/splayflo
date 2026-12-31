import type { ProceduralMotionRenderer } from "./ProceduralMotion.types";
import {
  PAPER_THROAT_FRAGMENT_SHADER,
  PAPER_THROAT_VERTEX_SHADER,
} from "./paperThroatShader";

/** Paper wrapped into a twisted tube with overhanging pleats and real depth occlusion. */
export async function createPaperThroatRenderer(): Promise<ProceduralMotionRenderer> {
  const T = await import("three");
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.setClearColor(0xcc_c0_a3);
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(62, 1, 0.03, 65);
  const geometry = new T.PlaneGeometry(1, 1, 224, 720);
  const uniforms = {
    uWinding: { value: 0 },
    uPinch: { value: 0 },
    uRibbon: { value: 0 },
  };
  const material = new T.ShaderMaterial({
    vertexShader: PAPER_THROAT_VERTEX_SHADER,
    fragmentShader: PAPER_THROAT_FRAGMENT_SHADER,
    side: T.DoubleSide,
    uniforms,
  });
  const sheet = new T.Mesh(geometry, material);
  sheet.frustumCulled = false;
  scene.add(sheet);
  const axisX = (z: number) =>
    0.54 * Math.sin(0.39 * z - 0.6) + 0.27 * Math.sin(0.17 * z + 0.5);
  const axisY = (z: number) =>
    0.33 * Math.sin(0.47 * z + 0.3) - 0.15 * Math.cos(0.19 * z);
  const gaze = new T.Vector3();
  const broadside = new T.Vector3();
  return {
    canvas,
    draw(frame, size) {
      if (frame.kind !== "paper-throat") {
        throw new Error("Paper Throat needs a paper tunnel frame.");
      }
      if (canvas.width !== size.width || canvas.height !== size.height) {
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / size.height;
        camera.updateProjectionMatrix();
      }
      const travel = frame.passage;
      const depth = -1.6 + 8.85 * travel;
      const enter = travel * travel * (3 - 2 * travel);
      camera.position.set(
        axisX(depth) + 0.32 * Math.cos(0.56 * depth),
        axisY(depth) + 0.18 * Math.sin(0.48 * depth + 1.3),
        -depth
      );
      const roll = -0.18 + 0.39 * enter;
      camera.up.set(Math.sin(roll), Math.cos(roll), 0);
      gaze.set(
        axisX(depth + 1.5) - 1.22 + 1.04 * enter,
        axisY(depth + 1.5) + 0.21 - 0.14 * enter,
        -depth - 1.65
      );
      // Begin opposite the open hem. The continuous pan finds the axis as the
      // hem passes the camera; the later viewpoint keeps the far bend in sight.
      broadside.set(axisX(depth) - 1.8, axisY(depth) - 0.71, -depth - 0.35);
      const findMouth = T.MathUtils.smoothstep(travel, 0.06, 0.49);
      camera.lookAt(gaze.lerp(broadside, 1 - findMouth));
      uniforms.uWinding.value = frame.winding;
      uniforms.uPinch.value = frame.pinch;
      uniforms.uRibbon.value = frame.ribbon;
      renderer.render(scene, camera);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
