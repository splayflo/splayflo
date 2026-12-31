import type { ProceduralMotionRenderer } from "./ProceduralMotion.types";
import {
  GRAIN_FRAGMENT,
  GRAIN_SHADOW_FRAGMENT,
  GRAIN_VERTEX,
  PLATE_FRAGMENT,
  PLATE_VERTEX,
} from "./resonancePlateShader";

type GrainBed = {
  origins: Float32Array;
  beds: Float32Array;
  grains: Float32Array;
  slopes: Float32Array;
};

let prepared: GrainBed | undefined;

/** Two crossed plate modes in a gently sheared material coordinate system. */
function standingWave(x: number, y: number) {
  const u = 0.91 * x + 0.32 * y + 0.085 * Math.sin(2.5 * y + 0.6) + 0.17;
  const v = -0.32 * x + 0.91 * y + 0.073 * Math.cos(2.8 * x - 0.4) - 0.23;
  const value =
    Math.cos(5.9 * u) * Math.cos(2.8 * v) -
    0.83 * Math.cos(2.8 * u + 0.27) * Math.cos(5.9 * v - 0.19);
  const du =
    -5.9 * Math.sin(5.9 * u) * Math.cos(2.8 * v) +
    2.324 * Math.sin(2.8 * u + 0.27) * Math.cos(5.9 * v - 0.19);
  const dv =
    -2.8 * Math.cos(5.9 * u) * Math.sin(2.8 * v) +
    4.897 * Math.cos(2.8 * u + 0.27) * Math.sin(5.9 * v - 0.19);
  return {
    value,
    x: du * 0.91 + dv * (-0.32 - 0.2044 * Math.sin(2.8 * x - 0.4)),
    y: du * (0.32 + 0.2125 * Math.cos(2.5 * y + 0.6)) + dv * 0.91,
  };
}

function grainBed(): GrainBed {
  if (prepared) {
    return prepared;
  }
  const columns = 288;
  const rows = 180;
  const count = columns * rows;
  const origins = new Float32Array(count * 3);
  const beds = new Float32Array(count * 4);
  const grains = new Float32Array(count * 4);
  const slopes = new Float32Array(count * 2);
  let state = 0xe_51_a8_73;
  const random = () => {
    state = (1_664_525 * state + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
  for (let i = 0; i < count; i++) {
    const x = (((i % columns) + random()) / columns - 0.5) * 4.6;
    const y = ((Math.floor(i / columns) + random()) / rows - 0.5) * 2.7;
    const spread = (random() + random() + random() - 1.5) * 1.8;
    const loose = random() < 0.022;
    const radius = random();
    const angle = random();
    const polish = random();
    const mineral = random();
    const height =
      (0.004 + 0.043 * Math.exp(-1.18 * spread * spread)) *
      (0.25 + 0.75 * mineral);
    origins.set([x, y, loose ? height * 0.22 : height], i * 3);
    grains.set([radius, angle, polish, mineral], i * 4);

    // Project each patch of loose pigment to the nearest zero contour. The
    // same identities persist between the two deposits and their loose state.
    let ax = x;
    let ay = y;
    let wave = standingWave(ax, ay);
    for (let pass = 0; pass < 6; pass++) {
      const grad2 = wave.x * wave.x + wave.y * wave.y;
      const step = Math.max(
        -0.16,
        Math.min(0.16, wave.value / (grad2 + 0.015))
      );
      ax -= wave.x * step;
      ay -= wave.y * step;
      wave = standingWave(ax, ay);
    }
    const grad = Math.max(0.001, Math.hypot(wave.x, wave.y));
    const nx = wave.x / grad;
    const ny = wave.y / grad;
    const width = 0.048 + 0.017 * Math.cos(2.3 * ax + 2.9 * ay);
    ax += spread * nx * width;
    ay += spread * ny * width;

    // The second mode collects onto diagonal ridges with crisp lozenge gaps.
    const a = 0.795;
    const b = 0.607;
    const spacing = 0.54;
    const along = a * x + b * y + 0.07;
    const across = -b * x + a * y + 0.16;
    const offA = along - Math.round(along / spacing) * spacing;
    const offB = across - Math.round(across / spacing) * spacing;
    const nearestA = Math.abs(offA) < Math.abs(offB);
    const bx = nearestA ? a : -b;
    const by = nearestA ? b : a;
    const offset = spread * 0.029 - (nearestA ? offA : offB);
    if (loose) {
      beds.set([x, y, x, y], i * 4);
    } else {
      beds.set([ax, ay, x + bx * offset, y + by * offset], i * 4);
    }
    slopes.set([spread * (ny - nx) * 0.7, spread * (by - bx) * 0.7], i * 2);
  }
  prepared = { origins, beds, grains, slopes };
  return prepared;
}

/** Two deposits of the same fixed grains, at analytical positions for any time. */
export async function createResonancePlateRenderer(): Promise<ProceduralMotionRenderer> {
  const T = await import("three");
  const canvas = document.createElement("canvas");
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: false,
    antialias: false,
    preserveDrawingBuffer: true,
  });
  const uniforms = {
    uSize: { value: new T.Vector2(1, 1) },
    uTime: { value: 0 },
    uModeShift: { value: 0 },
    uAgitation: { value: 0 },
    uGrainLight: { value: 0 },
    uFocusSweep: { value: 0 },
  };
  const plate = new T.Scene();
  const camera = new T.Camera();
  const enamel = new T.ShaderMaterial({
    uniforms,
    vertexShader: PLATE_VERTEX,
    fragmentShader: PLATE_FRAGMENT,
    depthTest: false,
    depthWrite: false,
  });
  const planeGeometry = new T.PlaneGeometry(2, 2);
  const base = new T.Mesh(planeGeometry, enamel);
  base.frustumCulled = false;
  plate.add(base);
  const geometry = new T.BufferGeometry();
  const { origins, beds, grains, slopes } = grainBed();
  geometry.setAttribute("position", new T.BufferAttribute(origins, 3));
  geometry.setAttribute("aBeds", new T.BufferAttribute(beds, 4));
  geometry.setAttribute("aGrain", new T.BufferAttribute(grains, 4));
  geometry.setAttribute("aSlope", new T.BufferAttribute(slopes, 2));
  const shadow = new T.ShaderMaterial({
    uniforms,
    vertexShader: GRAIN_VERTEX,
    fragmentShader: GRAIN_SHADOW_FRAGMENT,
    defines: { GRAIN_SHADOW: 1 },
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const copper = new T.ShaderMaterial({
    uniforms,
    vertexShader: GRAIN_VERTEX,
    fragmentShader: GRAIN_FRAGMENT,
    transparent: true,
    depthWrite: true,
  });
  const shadowBed = new T.Points(geometry, shadow);
  shadowBed.frustumCulled = false;
  shadowBed.renderOrder = 1;
  const deposit = new T.Points(geometry, copper);
  deposit.frustumCulled = false;
  deposit.renderOrder = 2;
  plate.add(shadowBed, deposit);
  let disposed = false;
  return {
    canvas,
    draw(frame, size) {
      if (disposed || frame.kind !== "resonance-plate") {
        throw new Error("The resonance plate renderer cannot draw this frame.");
      }
      if (canvas.width !== size.width || canvas.height !== size.height) {
        renderer.setSize(size.width, size.height, false);
      }
      uniforms.uSize.value.set(size.width, size.height);
      uniforms.uTime.value = frame.time;
      uniforms.uModeShift.value = frame.modeShift;
      uniforms.uAgitation.value = frame.agitation;
      uniforms.uGrainLight.value = frame.grainLight;
      uniforms.uFocusSweep.value = frame.focusSweep;
      renderer.render(plate, camera);
    },
    dispose() {
      if (disposed) {
        return;
      }
      disposed = true;
      geometry.dispose();
      planeGeometry.dispose();
      enamel.dispose();
      shadow.dispose();
      copper.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
