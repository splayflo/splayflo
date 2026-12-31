export type DepthConvention =
  | "marigold-spectral"
  | "grayscale-near-white"
  | "grayscale-near-black";

export type Size = { width: number; height: number };

export type DepthRenderer = {
  /** Without `output`, the canvas follows its on-screen width; an export passes its frame size. */
  draw(x: number, y: number, strength: number, output?: Size): void;
  dispose(): void;
};

/** Full-frame image with transparent pixels outside the prepared object. */
export type PreparedSceneLayer = {
  image: CanvasImageSource;
  /** Relative closeness to the camera: 0 far, 1 near. */
  proximity: number;
};

export type Matrix3 = readonly [
  readonly [number, number, number],
  readonly [number, number, number],
  readonly [number, number, number],
];

/** How far the phone has turned, in degrees, as the picture reads it: `h` sideways, `v` up and down. */
export type Turn = { h: number; v: number };

export type OneEuroSettings = {
  minCutoff: number;
  beta: number;
  dCutoff: number;
};

/** The feel of a moving picture: one table, held in `DEPTH_SCENE_FEEL`. */
export type DepthFeel = {
  /** Degrees of turn that bring the mix to tanh(1). */
  speedDeg: number;
  /** How much of the turn pans the whole room. */
  panWeight: number;
  /** Turn, in speeds, that brings the layers' shift to tanh(1). */
  depthTurn: number;
  /** Depth strength handed to the renderer. */
  depth: number;
  nearSign: 1 | -1;
  filter: OneEuroSettings;
  /** Share of the way a shown mix moves toward its target each display frame. */
  frameEase: number;
};

export type SceneMix = { pan: number; panV: number; px: number; py: number };

export type SceneLayout = {
  width: number;
  height: number;
  spareX: number;
  spareY: number;
};

/** What the tap's two requests answered. */
export type LookAroundAnswer = {
  motion: "granted" | "denied" | "unavailable";
  fullscreen: "entered" | "refused" | "unavailable";
};

export type DepthSceneOptions = {
  picture: HTMLImageElement;
  depth: HTMLImageElement;
  convention: DepthConvention;
  fit: "cover" | "contain";
  /** A touch or pen drag pans the room. */
  drag?: boolean;
  /** Keeps the room still and centered. */
  reducedMotion?: boolean;
  feel?: DepthFeel;
};

export type DepthScene = {
  /** Call inside a tap: asks for motion and fullscreen, then follows the phone where granted. */
  begin(): Promise<LookAroundAnswer>;
  /** Clears input offsets; the next phone reading becomes the new center. */
  recenter(): void;
  dispose(): void;
  readonly input: "pointer" | "tilt";
  /** True when the picture is shown flat: no WebGL, a picture over the texture limit, or a lost context. */
  readonly flat: boolean;
};
