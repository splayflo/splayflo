import type {
  ParallaxEasing,
  ParallaxFps,
  ParallaxLoop,
  ParallaxResolution,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

/** One relative depth per pixel, 0 near to 1 far, row by row from the top. */
export type DepthLightField = {
  values: Float32Array;
  width: number;
  height: number;
};

/** A point on the picture, 0–1 from its top-left corner. */
export type DepthLightPoint = { x: number; y: number };

export type DepthLightSettings = {
  light: DepthLightPoint;
  aim: DepthLightPoint;
  /** Where the light sits between the nearest (0) and farthest (1) surface. */
  lightDepth: number;
  /** The aim's depth, 0 near to 1 far; read from the map under the aim when absent. */
  aimDepth?: number;
  /** Farthest distance as a multiple of the nearest. */
  range: number;
  /** Full cone angle, in degrees. */
  cone: number;
  intensity: number;
  ambient: number;
  fog: number;
  thickness: number;
  color: [number, number, number];
};

/** One moment of light: the settings that change between Start and End. */
export type DepthLightKey = {
  light: DepthLightPoint;
  aim: DepthLightPoint;
  lightDepth: number;
  intensity: number;
  cone: number;
  fog: number;
  ambient: number;
  color: [number, number, number];
};

/** What holds still through the clip. */
export type DepthLightScene = {
  range: number;
  thickness: number;
  /** Share of the map's width the surfaces' depth is smoothed over, in percent. */
  smoothing: number;
};

export type DepthLightVideo = {
  duration: number;
  easing: ParallaxEasing;
  ramp: number;
  loop: ParallaxLoop;
  fps: ParallaxFps;
  resolution: ParallaxResolution;
};

/** The stored lighting of one Depth Light node. */
export type DepthLighting = {
  version: 1;
  start: DepthLightKey;
  end: DepthLightKey;
  scene: DepthLightScene;
  video: DepthLightVideo;
};

export type DepthLightMoment = "start" | "end";

/** Each key's aim depth, read once from the smoothed map. */
export type DepthLightAimDepths = { start: number; end: number };
