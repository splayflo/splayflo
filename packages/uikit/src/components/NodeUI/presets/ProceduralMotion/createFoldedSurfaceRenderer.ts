import type { FoldedSurfaceRenderer } from "./FoldedSurface.types";
import {
  FOLDED_SURFACE_COLORS,
  FOLDED_SURFACE_MESH,
} from "./foldedSurfaceConstants";
import { foldedSurfacePoint } from "./utils/foldedSurfacePoint";

/** Geometry, material coordinates and shadows are all generated locally. No picture is sampled. */
export async function createFoldedSurfaceRenderer(): Promise<FoldedSurfaceRenderer> {
  const T = await import("three");
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.NoToneMapping;
  renderer.setClearColor(FOLDED_SURFACE_COLORS.cream, 1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(45, 0.5, 0.1, 80);
  const geometry = new T.PlaneGeometry(
    1,
    1,
    FOLDED_SURFACE_MESH.widthSegments,
    FOLDED_SURFACE_MESH.heightSegments
  );
  const positions = geometry.getAttribute("position");
  const uv = geometry.getAttribute("uv");
  const stripeUniform = { value: 64 };
  const redUniform = { value: 0.53 };
  const redWidthUniform = { value: 1 };
  const creamUniform = { value: new T.Color(FOLDED_SURFACE_COLORS.cream) };
  const blackUniform = { value: new T.Color(FOLDED_SURFACE_COLORS.black) };
  const redColorUniform = { value: new T.Color(FOLDED_SURFACE_COLORS.red) };
  const material = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    shadowSide: T.DoubleSide,
  });
  material.defines = { USE_UV: "" };
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uStripes = stripeUniform;
    shader.uniforms.uRedBand = redUniform;
    shader.uniforms.uRedWidth = redWidthUniform;
    shader.uniforms.uCream = creamUniform;
    shader.uniforms.uInk = blackUniform;
    shader.uniforms.uRedInk = redColorUniform;
    shader.fragmentShader = `uniform float uStripes;uniform float uRedBand;uniform float uRedWidth;uniform vec3 uCream;uniform vec3 uInk;uniform vec3 uRedInk;\n${shader.fragmentShader}`;
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      float band = (vUv.y + vUv.x * .025) * uStripes;
      // Integrate stripe area across the pixel footprint. This stays stable
      // when the far pinch compresses several material bands into one pixel.
      float footprint = max(fwidth(band) * 1.3, .0001);
      float lo = band - footprint * .5, hi = band + footprint * .5;
      float a = floor(lo) * .5 + max(fract(lo) - .5, 0.);
      float b = floor(hi) * .5 + max(fract(hi) - .5, 0.);
      float ink = clamp((b - a) / footprint, 0., 1.);
      float marked = floor(uRedBand * uStripes);
      // Remove only the marked stripe from the regular pattern, then integrate its
      // new width about the same material center. Its neighbors keep their widths.
      float originalRed = clamp((min(hi, marked + 1.) - max(lo, marked + .5)) / footprint, 0., ink);
      float edge = .25 * (uRedWidth - 1.);
      float measuredRed = (min(hi, marked + 1. + edge) - max(lo, marked + .5 - edge)) / footprint;
      float black = ink - originalRed;
      float red = clamp(measuredRed, 0., 1. - black);
      // Preserve the original anti-aliasing exactly at the neutral width.
      if (uRedWidth == 1.) red = originalRed;
      diffuseColor.rgb = uCream * (1. - ink + (originalRed - red)) + uInk * black + uRedInk * red;
    `
    );
  };
  const mesh = new T.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  scene.add(mesh);
  scene.add(new T.AmbientLight("#fffaf0", 2.05));
  const light = new T.DirectionalLight("#fffdf6", 1.05);
  light.position.set(-5, 8, 8);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.camera.left = -8;
  light.shadow.camera.right = 8;
  light.shadow.camera.top = 8;
  light.shadow.camera.bottom = -8;
  light.shadow.camera.near = 0.5;
  light.shadow.camera.far = 40;
  light.shadow.bias = -0.0002;
  light.shadow.normalBias = 0.018;
  scene.add(light);
  scene.add(light.target);
  let lastShape = "";
  let lastSize = "";
  let disposed = false;
  return {
    canvas,
    draw(frame, size) {
      if (disposed) {
        throw new Error("The folded surface renderer has been disposed.");
      }
      const pose = frame.pose;
      const shape = [
        pose.fold,
        pose.curl,
        pose.twist,
        pose.wave,
        pose.depth,
      ].join("/");
      if (shape !== lastShape) {
        for (let index = 0; index < positions.count; index++) {
          const point = foldedSurfacePoint(
            uv.getX(index),
            uv.getY(index),
            pose
          );
          positions.setXYZ(index, point.x, point.y, point.z);
        }
        positions.needsUpdate = true;
        geometry.computeVertexNormals();
        geometry.computeBoundingSphere();
        lastShape = shape;
      }
      const nextSize = `${size.width}/${size.height}`;
      if (nextSize !== lastSize) {
        renderer.setSize(size.width, size.height, false);
        camera.aspect = size.width / size.height;
        lastSize = nextSize;
      }
      stripeUniform.value = frame.stripes;
      redUniform.value = frame.redBand;
      redWidthUniform.value = frame.redWidth ?? 1;
      const yaw = T.MathUtils.degToRad(pose.yaw),
        pitch = T.MathUtils.degToRad(pose.pitch),
        roll = T.MathUtils.degToRad(pose.roll);
      const target = new T.Vector3(pose.panX * 1.5, pose.panY * 1.7, 0);
      const radius = 7.5;
      camera.position.set(
        target.x + Math.sin(yaw) * Math.cos(pitch) * radius,
        target.y + Math.sin(pitch) * radius,
        Math.cos(yaw) * Math.cos(pitch) * radius
      );
      camera.up.set(Math.sin(roll), Math.cos(roll), 0);
      camera.zoom = pose.zoom;
      camera.lookAt(target);
      camera.updateProjectionMatrix();
      renderer.render(scene, camera);
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      geometry.dispose();
      material.dispose();
      light.shadow.map?.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
