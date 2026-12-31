import {
  AlwaysDepth,
  Color,
  DoubleSide,
  HalfFloatType,
  NoBlending,
  type Object3D,
  type PerspectiveCamera,
  ShaderMaterial,
  Vector2,
  type WebGLRenderer,
  WebGLRenderTarget,
} from "three";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { FullScreenQuad } from "three/addons/postprocessing/Pass.js";
import type { ModelScene } from "./buildModelScene";
import { MODEL_CLAY_DETAIL } from "./constants";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Clay's details over the lit clay. Cavity is Blender Workbench's screen-space
// curvature: how the view normal spreads across a step of `unit` pixels, soft
// clamped, ridges lighter and valleys darker, nothing at the silhouette. It
// has no threshold, so a soft, slightly noisy surface reads as clearly as a
// hard one. Occlusion is three's GTAO, darkening creases however it is lit.
// The depth written is the model's, so the floor drawn afterwards still hides
// behind it.
const fragmentShader = /* glsl */ `
  #include <packing>
  uniform sampler2D tLit;
  uniform sampler2D tOcclusion;
  uniform sampler2D tDepth;
  uniform sampler2D tNormal;
  uniform vec2 resolution;
  uniform float unit;
  uniform float cavity;
  uniform float ridgeControl;
  uniform float valleyControl;
  uniform float occlusion;
  varying vec2 vUv;

  vec3 normalAt(vec2 uv) {
    return unpackRGBToNormal(texture2D(tNormal, uv).rgb);
  }
  float softClamp(float curvature, float control) {
    return curvature < 0.5 / control ? curvature * (1.0 - curvature * control) : 0.25 / control;
  }
  void main() {
    vec4 lit = texture2D(tLit, vUv);
    float cover = lit.a;
    if (cover < 0.001) {
      gl_FragColor = vec4(0.0);
      gl_FragDepth = 1.0;
      return;
    }
    vec2 step = unit / resolution;
    float curvature = 0.0;
    bool edge =
      texture2D(tLit, vUv + vec2(step.x, 0.0)).a < 0.5 ||
      texture2D(tLit, vUv - vec2(step.x, 0.0)).a < 0.5 ||
      texture2D(tLit, vUv + vec2(0.0, step.y)).a < 0.5 ||
      texture2D(tLit, vUv - vec2(0.0, step.y)).a < 0.5;
    if (!edge) {
      float spread =
        (normalAt(vUv + vec2(0.0, step.y)).y - normalAt(vUv - vec2(0.0, step.y)).y) +
        (normalAt(vUv + vec2(step.x, 0.0)).x - normalAt(vUv - vec2(step.x, 0.0)).x);
      curvature = spread < 0.0
        ? -2.0 * softClamp(-spread, valleyControl)
        : 2.0 * softClamp(spread, ridgeControl);
    }
    vec3 color = lit.rgb / cover;
    color *= clamp(1.0 + curvature * cavity, 0.0, 2.0);
    color *= mix(1.0, texture2D(tOcclusion, vUv).r, occlusion);
    gl_FragColor = vec4(linearToOutputTexel(vec4(color, 1.0)).rgb * cover, cover);
    gl_FragDepth = texture2D(tDepth, vUv).x;
  }
`;

export type ClayDetailPasses = {
  /**
   * Draws the model as clay with its details, Cavity and Occlusion each on or
   * off, to the screen, then `overlay` (the floor) over it, depth-tested.
   */
  paint: (
    model: ModelScene,
    camera: PerspectiveCamera,
    overlay: Object3D | undefined,
    details: { cavity: boolean; occlusion: boolean }
  ) => void;
  dispose: () => void;
};

/**
 * Clay's detail passes, on one renderer: the normals, depth and ambient
 * occlusion (three's GTAO), the model lit as clay into a multisampled target,
 * then one full-screen pass that adds the cavity and the occlusion
 * (`MODEL_CLAY_DETAIL`). Targets follow the drawing buffer's size, and the
 * cavity's step is in pixels of a frame `referencePx` tall, scaled with the
 * frame, so the live view and the View show the same details.
 */
export function createClayDetailPasses(
  renderer: WebGLRenderer
): ClayDetailPasses {
  const size = new Vector2();
  const clearColor = new Color();
  const lit = new WebGLRenderTarget(1, 1, { samples: 4, type: HalfFloatType });
  let occlusionPass: GTAOPass | null = null;
  const material = new ShaderMaterial({
    uniforms: {
      tLit: { value: lit.texture },
      tOcclusion: { value: null },
      tDepth: { value: null },
      tNormal: { value: null },
      resolution: { value: new Vector2(1, 1) },
      unit: { value: 1 },
      cavity: { value: MODEL_CLAY_DETAIL.cavity },
      ridgeControl: { value: MODEL_CLAY_DETAIL.ridgeControl },
      valleyControl: { value: MODEL_CLAY_DETAIL.valleyControl },
      occlusion: { value: MODEL_CLAY_DETAIL.occlusion },
    },
    vertexShader,
    fragmentShader,
    blending: NoBlending,
    // Depth is written from the model's own: a test that always passes, since
    // with no test at all WebGL writes no depth.
    depthTest: true,
    depthFunc: AlwaysDepth,
    depthWrite: true,
  });
  const quad = new FullScreenQuad(material);

  return {
    paint(model, camera, overlay, details) {
      renderer.getDrawingBufferSize(size);
      const width = Math.max(1, Math.floor(size.x));
      const height = Math.max(1, Math.floor(size.y));
      if (lit.width !== width || lit.height !== height) {
        lit.setSize(width, height);
        occlusionPass?.setSize(width, height);
      }
      if (occlusionPass === null) {
        occlusionPass = new GTAOPass(model.scene, camera, width, height);
        occlusionPass.output = GTAOPass.OUTPUT.Off;
        occlusionPass.normalMaterial.side = DoubleSide;
        occlusionPass.updateGtaoMaterial({
          radius: MODEL_CLAY_DETAIL.occlusionRadius,
        });
      }
      occlusionPass.scene = model.scene;
      occlusionPass.camera = camera;
      const overlayShown = overlay?.visible === true;
      if (overlay) {
        overlay.visible = false;
      }
      const target = renderer.getRenderTarget();

      occlusionPass.render(renderer, lit, lit, 0, false);
      // Cleared to nothing whatever the renderer's own background: the lit
      // target's alpha is what says where the model is.
      renderer.getClearColor(clearColor);
      const clearAlpha = renderer.getClearAlpha();
      renderer.setRenderTarget(lit);
      renderer.setClearColor(0x00_00_00, 0);
      renderer.clear();
      renderer.render(model.scene, camera);
      renderer.setClearColor(clearColor, clearAlpha);
      renderer.setRenderTarget(target);

      const { uniforms } = material;
      uniforms.tOcclusion.value = occlusionPass.gtaoMap;
      uniforms.tDepth.value = occlusionPass.depthTexture;
      uniforms.tNormal.value = occlusionPass.normalTexture;
      uniforms.resolution.value.set(width, height);
      uniforms.unit.value =
        Math.min(width, height) / MODEL_CLAY_DETAIL.referencePx;
      uniforms.cavity.value = details.cavity ? MODEL_CLAY_DETAIL.cavity : 0;
      uniforms.occlusion.value = details.occlusion
        ? MODEL_CLAY_DETAIL.occlusion
        : 0;
      quad.render(renderer);

      if (overlay && overlayShown) {
        overlay.visible = true;
        model.model.visible = false;
        const autoClear = renderer.autoClear;
        renderer.autoClear = false;
        renderer.render(model.scene, camera);
        renderer.autoClear = autoClear;
        model.model.visible = true;
      }
    },
    dispose() {
      lit.dispose();
      occlusionPass?.dispose();
      material.dispose();
      quad.dispose();
    },
  };
}
