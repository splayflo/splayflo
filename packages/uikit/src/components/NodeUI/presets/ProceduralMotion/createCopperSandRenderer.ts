import { CopperSandPlayback } from "./copperSandPlayback";
import type {
  ProceduralMotionFrame,
  ProceduralMotionRenderer,
} from "./ProceduralMotion.types";
import {
  GRAIN_FRAGMENT,
  GRAIN_SHADOW_FRAGMENT,
  PLATE_VERTEX,
} from "./resonancePlateShader";

// Grazing light across brushed, oxidized metal gives the copper an identifiable surface.
const plateFragment = `
varying vec2 vPlate;
float hash(vec2 p) {return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main() {
  vec2 p=vPlate;
  float across=p.x*.42+p.y*.91;
  float light=exp(-1.65*pow(across-.19,2.)-.27*pow(p.x+.45,2.));
  vec2 px=floor(p*820.);
  float dust=hash(px);
  float brush=hash(vec2(floor(63.*p.x+2.4*p.y),floor(1090.*across)));
  float stain=.5+.5*cos(2.6*p.x+.65*sin(6.*p.y)+2.8*p.y);
  vec3 metal=mix(vec3(.021,.042,.047),vec3(.113,.185,.185),light*(.61+.21*stain));
  metal += (dust-.5)*.022 + (brush-.5)*.012;
  gl_FragColor=vec4(metal,1.);
}
`;
const vertexShader = `
uniform vec2 uSize;
attribute vec4 aMotion;
attribute vec4 aMaterial;
varying vec4 vGrain;
varying vec4 vLight;
void main() {
  vec2 velocity = aMotion.zw;
  float speed = length(velocity);
  float angle = aMaterial.y * 6.283 + dot(velocity, vec2(1.4,-1.8));
  vGrain = vec4(cos(angle), sin(angle), aMaterial.zw);
  float gleam = .5 + .5*cos(2.2*aMotion.x - 3.0*aMotion.y);
  vLight = vec4(.56, gleam, .23+min(.70,speed*2.), clamp((aMaterial.x-.0016)*270.,0.,1.));
  float size = max(1.7, 2.85*aMaterial.x*uSize.y);
  vec2 p = aMotion.xy;
  #ifdef GRAIN_SHADOW
    p += vec2(.64,-.83) * (.0014+.007*speed);
    size *= 1.45;
  #endif
  gl_PointSize = size;
  gl_Position = vec4(2.*p/vec2(uSize.x/uSize.y,1.), -.12-6.*aMaterial.x-.02*speed,1.);
}
`;

// Simulation data stays in plate coordinates. Only this pass chooses the glyph.
export async function createCopperSandRenderer(): Promise<ProceduralMotionRenderer> {
  const T = await import("three");
  const playback = new CopperSandPlayback();
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  const scene = new T.Scene();
  const camera = new T.Camera();
  const uniforms = { uSize: { value: new T.Vector2(1, 1) } };
  const plate = new T.PlaneGeometry(2, 2);
  const enamel = new T.ShaderMaterial({
    uniforms,
    vertexShader: PLATE_VERTEX,
    fragmentShader: plateFragment,
    depthTest: false,
    depthWrite: false,
  });
  const base = new T.Mesh(plate, enamel);
  base.frustumCulled = false;
  const geometry = new T.BufferGeometry();
  const motion = new T.BufferAttribute(playback.bed.state, 4).setUsage(
    T.DynamicDrawUsage
  );
  geometry.setAttribute("aMotion", motion);
  geometry.setAttribute(
    "aMaterial",
    new T.BufferAttribute(playback.bed.material, 4)
  );
  geometry.setDrawRange(0, motion.count);
  const shadow = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: GRAIN_SHADOW_FRAGMENT,
    defines: { GRAIN_SHADOW: 1 },
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const copper = new T.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: GRAIN_FRAGMENT,
    transparent: true,
  });
  const shade = new T.Points(geometry, shadow);
  const grains = new T.Points(geometry, copper);
  shade.frustumCulled = grains.frustumCulled = false;
  shade.renderOrder = 1;
  grains.renderOrder = 2;
  scene.add(base, shade, grains);
  const draw = (
    frame: ProceduralMotionFrame,
    size: { width: number; height: number },
    budgetMs?: number
  ) => {
    if (frame.kind !== "copper-sand") {
      throw new Error("Copper Sand requires a sand frame.");
    }
    const done = playback.seek(
      frame.scene,
      frame.features,
      frame.time,
      budgetMs
    );
    if (!done) {
      return false;
    }
    motion.needsUpdate = true;
    if (canvas.width !== size.width || canvas.height !== size.height) {
      renderer.setSize(size.width, size.height, false);
    }
    uniforms.uSize.value.set(size.width, size.height);
    renderer.render(scene, camera);
    return done;
  };
  return {
    canvas,
    draw,
    drawPreview: (frame, size) => draw(frame, size, 7),
    dispose() {
      geometry.dispose();
      plate.dispose();
      enamel.dispose();
      copper.dispose();
      shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
