import { DEFAULT_SCENE_MOVE } from "@/components/NodeUI/presets/ParallaxScene/constants";
import type { DepthLightVideo } from "./DepthLight.types";

/** Vertical field of view the picture is assumed to have, in degrees. */
export const DEPTH_LIGHT_FOV = 45;

/** Longest side of the render buffer, in pixels. */
export const DEPTH_LIGHT_MAX_RENDER = 1024;

/**
 * How the depth that surfaces face by is smoothed: radius as a share of the
 * map's width, and how far apart two depths may be and still blend. Shadows
 * and fog keep the unsmoothed depth.
 */
export const DEPTH_LIGHT_SURFACE_SMOOTHING = { radius: 0.006, tolerance: 0.03 };

/**
 * Natural light colors, warmest first. Candle, Tungsten and Soft white are
 * blackbody colors at 1900 K, 2700 K and 4500 K; Warm is about 3400 K.
 */
export const DEPTH_LIGHT_COLORS = {
  candle: [1, 132 / 255, 0],
  tungsten: [1, 167 / 255, 87 / 255],
  warm: [1, 0.78, 0.52],
  softWhite: [1, 218 / 255, 187 / 255],
  white: [1, 1, 1],
  moonlight: [0.6, 0.8, 1],
} satisfies Record<string, [number, number, number]>;

/** Raise when a change to the renderer or the shaders alters a drawn pixel. */
export const DEPTH_LIGHT_RENDER_VERSION = 1;
/** Raise when Auto's pick changes: a node with nothing stored renders what Auto picks. */
export const AUTO_LIGHT_VERSION = 1;
/** The full-size still's long side is capped here. */
export const DEPTH_LIGHT_STILL_MAX_PX = 4096;
/** Surface smoothing a new node starts with, in percent of the map's width. */
export const DEPTH_LIGHT_DEFAULT_SMOOTHING = 1.3;

export const DEPTH_LIGHT_DEFAULT_VIDEO = {
  duration: 5,
  easing: "smooth",
  ramp: DEFAULT_SCENE_MOVE.ramp,
  loop: "once",
  fps: 30,
  resolution: "1080p",
} satisfies DepthLightVideo;

/** The video's short side by Resolution, in pixels. */
export const DEPTH_LIGHT_SHORT_SIDE = { "720p": 720, "1080p": 1080 };

export const DEPTH_LIGHT_GIF_LONG_SIDE_PX = 480;
export const DEPTH_LIGHT_GIF_FPS = 20;

/** The sliders' ranges; a stored number outside them is clamped to them. */
export const DEPTH_LIGHT_RANGES = {
  intensity: { min: 0, max: 4, step: 0.05 },
  cone: { min: 5, max: 120, step: 1 },
  fog: { min: 0, max: 3, step: 0.05 },
  ambient: { min: 0, max: 1, step: 0.01 },
  lightDepth: { min: 0, max: 1, step: 0.01 },
  range: { min: 1.5, max: 40, step: 0.5 },
  thickness: { min: 0.02, max: 2, step: 0.02 },
  smoothing: { min: 0.1, max: 12, step: 0.1 },
};

export const DEPTH_LIGHT_VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

/*
 * Every pixel becomes a point in front of a pinhole camera: its direction from
 * the picture position, its distance from the depth map. Marigold's depth is
 * relative log depth, so distance runs from 1 (nearest) to uRange (farthest)
 * exponentially. Surfaces face the way their neighbors' points on a smoothed
 * copy of the map (uSurface) say, so the map's fine texture does not glitter;
 * a ray march through the fog between the camera and each surface gathers
 * spotlight that no nearer surface blocks. Occlusion is read from the depth
 * map only, so every surface is assumed to be uThickness of its own distance
 * deep.
 */
const DEPTH_LIGHT_COMMON = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uDepth;
uniform sampler2D uSurface;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uTanHalf;
uniform float uRange;
uniform vec3 uLightPos;
uniform vec3 uLightDir;
uniform float uLightReach;
uniform float uCosOuter;
uniform float uCosInner;
uniform float uFog;
uniform float uThickness;

float sceneZ(vec2 uv) {
  return pow(uRange, texture(uDepth, uv).r);
}

vec3 rayDir(vec2 uv) {
  return vec3((uv.x * 2.0 - 1.0) * uAspect * uTanHalf, (uv.y * 2.0 - 1.0) * uTanHalf, 1.0);
}

vec3 pointAt(vec2 uv) {
  return rayDir(uv) * sceneZ(uv);
}

vec2 project(vec3 p) {
  return vec2(p.x / (p.z * uAspect * uTanHalf), p.y / (p.z * uTanHalf)) * 0.5 + 0.5;
}

vec3 surfacePointAt(vec2 uv) {
  return rayDir(uv) * pow(uRange, texture(uSurface, uv).r);
}

// Interleaved gradient noise: a different 0–1 offset per pixel, spread so
// that any 3x3 block averages out.
float noise(vec2 pixel) {
  return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715))));
}

// The surface's run along one axis (a texel step), from the widest span that
// crosses no edge. Where a surface is nearly flat, each of the map's 256
// depth steps is tens of pixels wide, and only a span wider than a step reads
// the slope rather than the stair. At an edge even two texels out, only the
// near side counts.
vec3 runAlong(vec2 uv, vec3 s, vec2 axis) {
  float edge = 0.04 * s.z;
  for (int k = 0; k < 2; k++) {
    float span = k == 0 ? 24.0 : 8.0;
    vec3 a = surfacePointAt(uv + axis * span) - s;
    vec3 b = s - surfacePointAt(uv - axis * span);
    if (abs(a.z - b.z) <= edge) {
      return (a + b) * 0.5;
    }
  }
  vec3 a = surfacePointAt(uv + axis * 2.0) - s;
  vec3 b = s - surfacePointAt(uv - axis * 2.0);
  return abs(a.z - b.z) > edge ? (abs(a.z) < abs(b.z) ? a : b) : (a + b) * 0.5;
}

// Where a pixel's surface is lit from and which way it faces. A pixel on a
// depth edge blends two surfaces, so its point floats between them:
// onSurface drops there, and the light is taken at the nearer surface, since
// the depth in between passes the light's own distance and a point floating
// at it flares.
void surfaceAt(vec2 uv, out vec3 lp, out vec3 n, out float onSurface) {
  vec3 p = pointAt(uv);
  vec2 stepX = vec2(uTexel.x * 2.0, 0.0);
  vec2 stepY = vec2(0.0, uTexel.y * 2.0);
  vec3 xa = pointAt(uv + stepX) - p;
  vec3 xb = p - pointAt(uv - stepX);
  vec3 ya = pointAt(uv + stepY) - p;
  vec3 yb = p - pointAt(uv - stepY);
  float jump = max(abs(xa.z - xb.z), abs(ya.z - yb.z)) / p.z;
  onSurface = 1.0 - smoothstep(0.02, 0.08, jump);
  float nearZ = min(
    p.z,
    min(min(p.z + xa.z, p.z - xb.z), min(p.z + ya.z, p.z - yb.z)));
  lp = rayDir(uv) * mix(nearZ, p.z, onSurface);

  vec3 s = surfacePointAt(uv);
  n = normalize(cross(
    runAlong(uv, s, vec2(0.0, uTexel.y)),
    runAlong(uv, s, vec2(uTexel.x, 0.0))));
}

// 1 when nothing in the depth map stands between p and the light. A
// sample's blocking ramps in as it falls further behind the surface, so a
// shadow's edge fades instead of flipping on and off in bands. jitter (0–1)
// shifts every sample along the way; 0.5 keeps them evenly spaced.
float visibility(vec3 p, int steps, float jitter) {
  float occlusion = 0.0;
  for (int i = 1; i <= 128; i++) {
    if (i > steps) {
      break;
    }
    float t = (float(i) - 0.5 + jitter) / float(steps + 1);
    vec3 q = mix(p, uLightPos, t);
    if (q.z <= 0.05) {
      break;
    }
    vec2 uv = project(q);
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) {
      break;
    }
    float z = sceneZ(uv);
    float behind = (q.z - z) / q.z;
    // How deep into the assumed thickness the sample sits: blocking fades out
    // toward the far side, so a surface does not end in a hard lit edge.
    float depthIn = (q.z - z) / (z * uThickness);
    if (behind > 0.0 && depthIn < 1.0) {
      occlusion = max(
        occlusion,
        smoothstep(0.02, 0.1, behind) * (1.0 - smoothstep(0.6, 1.0, depthIn))
      );
    }
  }
  return 1.0 - occlusion;
}

// Spotlight reaching p: cone and distance falloff; occlusion is the caller's.
float spot(vec3 p, out vec3 toLight) {
  vec3 offset = uLightPos - p;
  float dist = length(offset);
  toLight = offset / max(dist, 1e-4);
  float cone = smoothstep(uCosOuter, uCosInner, dot(-toLight, uLightDir));
  // Capped so surfaces and fog right beside the light do not flare.
  float falloff = min(1.5, (uLightReach * uLightReach) / max(dist * dist, 1e-4));
  return cone * falloff;
}
`;

/** Fog pass, at half size: light scattered toward the camera, and what passes. */
export const DEPTH_LIGHT_FOG_SHADER = `${DEPTH_LIGHT_COMMON}
void main() {
  vec3 dir = rayDir(vUv);
  float sigma = uFog * 8.0 / uRange;
  float start = 0.2;
  float end = sceneZ(vUv);
  const int FOG_STEPS = 32;
  float stepZ = (end - start) / float(FOG_STEPS);
  float stepLength = stepZ * length(dir);
  float jitter = noise(gl_FragCoord.xy);
  float scattered = 0.0;
  float transmittance = 1.0;
  if (sigma > 0.0) {
    for (int i = 0; i < FOG_STEPS; i++) {
      vec3 q = dir * (start + (float(i) + jitter) * stepZ);
      vec3 toLight;
      float reach = spot(q, toLight);
      if (reach > 0.001) {
        scattered += transmittance * sigma * stepLength * reach * visibility(q, 24, 0.5);
      }
      transmittance *= exp(-sigma * 0.25 * stepLength);
    }
  }
  outColor = vec4(scattered, transmittance, 0.0, 1.0);
}`;

/**
 * Surface shadow pass, at full size: how much of the spotlight reaches each
 * surface. Every pixel starts its march at its own offset, which turns the
 * march's steps from stripes into grain the final pass averages away.
 */
export const DEPTH_LIGHT_SHADOW_SHADER = `${DEPTH_LIGHT_COMMON}
void main() {
  vec3 lp;
  vec3 n;
  float onSurface;
  surfaceAt(vUv, lp, n, onSurface);
  vec3 toLight;
  float visible = 1.0;
  if (spot(lp, toLight) > 0.001) {
    // Starting off the surface keeps it from shadowing itself at grazing light.
    visible = visibility(lp + n * 0.02 * lp.z, 64, noise(gl_FragCoord.xy));
  }
  outColor = vec4(visible, 0.0, 0.0, 1.0);
}`;

/** Final pass: lit surfaces, seen through the smoothed fog. */
export const DEPTH_LIGHT_FRAGMENT_SHADER = `${DEPTH_LIGHT_COMMON}
uniform sampler2D uImage;
uniform sampler2D uFogBuffer;
uniform vec2 uFogTexel;
uniform sampler2D uShadow;
uniform vec2 uShadowTexel;
uniform vec3 uLightColor;
uniform float uIntensity;
uniform float uAmbient;

void main() {
  vec3 albedo = texture(uImage, vUv).rgb;
  vec3 lp;
  vec3 n;
  float onSurface;
  surfaceAt(vUv, lp, n, onSurface);

  // A tent over 3x3 shadow pixels averages the march's grain; a neighbor at
  // another depth is another surface, and its shadow is left out.
  float z = sceneZ(vUv);
  float visible = 0.0;
  float total = 0.0;
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      vec2 uv = vUv + vec2(float(x), float(y)) * uShadowTexel;
      float weight = (2.0 - abs(float(x))) * (2.0 - abs(float(y)))
        * (1.0 - smoothstep(0.01, 0.05, abs(sceneZ(uv) - z) / z));
      visible += weight * texture(uShadow, uv).r;
      total += weight;
    }
  }
  visible /= total;

  vec3 toLight;
  float reach = spot(lp, toLight);
  float lit = reach * max(dot(n, toLight), 0.0) * visible * onSurface;

  // A tent over 3x3 fog texels hides the march's per-pixel jitter.
  vec2 fog = vec2(0.0);
  for (int y = -1; y <= 1; y++) {
    for (int x = -1; x <= 1; x++) {
      float weight = (2.0 - abs(float(x))) * (2.0 - abs(float(y)));
      fog += weight * texture(uFogBuffer, vUv + vec2(float(x), float(y)) * uFogTexel).rg;
    }
  }
  fog /= 16.0;

  vec3 surface = albedo * (uAmbient + uLightColor * uIntensity * lit);
  vec3 color = surface * fog.g + uLightColor * uIntensity * fog.r;
  outColor = vec4(min(color, vec3(1.0)), 1.0);
}`;
