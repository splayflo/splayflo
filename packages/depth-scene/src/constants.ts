import type { DepthFeel } from "./types";

/** A depth strength of 100 moves the nearest surface this far, as a share of the picture. */
export const MAX_DEPTH_DISPLACEMENT = 0.06;
/** Depth Preview's crop at strength 100: it hides the clamped edge the largest shift would show. */
export const DEPTH_CROP_SCALE = 0.86;
/** The most strength the renderer takes; Depth Preview's slider stops at 100. */
export const DEPTH_STRENGTH_LIMIT = 200;

/** The spec's feel table: Split, 120 degree speed, tanh edges. No tuning number lives anywhere else. */
export const DEPTH_SCENE_FEEL = {
  speedDeg: 120,
  panWeight: 0.35,
  depthTurn: 0.5,
  depth: 200,
  nearSign: 1,
  filter: { minCutoff: 0.4, beta: 0.08, dCutoff: 1 },
  frameEase: 0.5,
} satisfies DepthFeel;

/** The scene draws at most this many device pixels per layout pixel. */
export const DEPTH_SCENE_MAX_DPR = 2;
/** A drag across this many pixels pans a full spare width, however little room there is to pan. */
export const DRAG_MIN_SPARE_PX = 80;
/** The scene stops asking for frames once every value is this close to its target. */
export const DEPTH_SCENE_SETTLE = 1e-4;

/** Content reconstruction: normalized depth jumps and source-image displacement. */
export const DEPTH_QUALITY = {
  edgeJump: 0.04,
  edgeRefineRadius: 2,
  edgeColorSigma: 24,
  layerLongSide: 768,
  minimumDisplacement: 0.025,
  edgeWeight: 1.5,
  samplesPerPixel: 1.25,
  minimumSamples: 32,
  maximumSamples: 384,
  surfaceTolerance: 2 / 255,
};

/** Source-space boundary reconstruction policy, measured at a 1024-pixel long side. */
export const DEPTH_BOUNDARY_POLICY = {
  referenceLongSide: 1024,
  donorClearance: 7,
  supportMargin: 6,
};

export const DEPTH_FILL_DIRECTIONS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
] satisfies readonly (readonly [number, number])[];

// Matplotlib _Spectral_data, scaled to sRGB bytes. ColorBrewer palette.
// https://github.com/matplotlib/matplotlib/blob/main/lib/matplotlib/_cm.py
export const SPECTRAL_STOPS = [
  [158, 1, 66],
  [213, 62, 79],
  [244, 109, 67],
  [253, 174, 97],
  [254, 224, 139],
  [255, 255, 191],
  [230, 245, 152],
  [171, 221, 164],
  [102, 194, 165],
  [50, 136, 189],
  [94, 79, 162],
] satisfies readonly (readonly [number, number, number])[];

export const DEPTH_VERTEX_SHADER = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;

export const DEPTH_FRAGMENT_SHADER = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uImage;
uniform sampler2D uDepth;
uniform sampler2D uBackground;
uniform vec2 uOffset;
uniform vec2 uTexel;
uniform float uCrop;
uniform float uSamples;
void main() {
  vec2 base = (vUv - 0.5) * uCrop + 0.5;
  if (dot(uOffset, uOffset) < 0.000000001) {
    gl_FragColor = texture2D(uImage, base);
    return;
  }
  float previous = 1.0;
  float previousDelta = -1.0;
  // A crossing is visible only if the ray actually meets a surface. A jump
  // from the background to the foreground is a hole, not a connecting wall.
  for (int i = 0; i <= ${DEPTH_QUALITY.maximumSamples}; i++) {
    if (float(i) > uSamples) break;
    float layer = 1.0 - float(i) / uSamples;
    float proximity = 1.0 - texture2D(uDepth, base - uOffset * layer).r;
    float delta = proximity - layer;
    if (delta >= 0.0 && previousDelta < 0.0) {
      float nearLayer = previous;
      float farLayer = layer;
      for (int refine = 0; refine < 6; refine++) {
        float middle = (nearLayer + farLayer) * 0.5;
        float atMiddle = 1.0 - texture2D(uDepth, base - uOffset * middle).r;
        if (atMiddle >= middle) farLayer = middle;
        else nearLayer = middle;
      }
      float hit = (nearLayer + farLayer) * 0.5;
      vec2 uv = base - uOffset * hit;
      float surface = 1.0 - texture2D(uDepth, uv).r;
      if (abs(surface - hit) < ${DEPTH_QUALITY.surfaceTolerance}) {
        gl_FragColor = texture2D(uImage, clamp(uv, uTexel * 0.5, 1.0 - uTexel * 0.5));
        return;
      }
    }
    previous = layer;
    previousDelta = delta;
  }
  // Separate reconstructed background: its alpha stores far-surface depth.
  vec2 backgroundUv = base;
  for (int i = 0; i < 4; i++) {
    float depth = texture2D(uBackground, backgroundUv).a;
    backgroundUv = base - uOffset * (1.0 - depth);
  }
  gl_FragColor = vec4(texture2D(uBackground, clamp(backgroundUv, uTexel * 0.5, 1.0 - uTexel * 0.5)).rgb, 1.0);
}`;

/** Source-transition and paired-donor policy, calibrated at a 1024-pixel long side. */
export const PREPARED_BOUNDARY_REFINEMENT = {
  referenceLongSide: 1024,
  transitionRadius: 2,
  minimumFarSearchRadius: 4,
  opaqueThreshold: 127,
  farSearchRadius: 12,
  farClearance: 3,
  donorClearance: 7,
  supportMargin: 6,
  depthGap: 0.2,
  donorDepthGap: 0.04,
  bins: 16,
  foregroundColorLimit: 130,
  colorAdvantage: 25,
  backgroundColorLimit: 100,
  minimumColorAxisSquared: 400,
  minimumMix: 0.04,
  maximumMixResidual: 60,
};

/** Foreground edge depth support, measured at a 1024-pixel long side. */
export const FOREGROUND_DEPTH_SUPPORT = {
  referenceLongSide: 1024,
  edgeRadius: 2,
  opaqueCoreRadius: 2,
  searchRadius: 8,
  opaqueAlpha: 254,
  edgeAlpha: 128,
  minimumDepthGap: 0.08,
};
