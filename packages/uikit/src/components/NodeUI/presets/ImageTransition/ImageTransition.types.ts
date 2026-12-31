export type ImageTransitionPoint = { x: number; y: number };
export type ImageTransitionFraming = ImageTransitionPoint & {
  zoom: number;
  rotation?: number;
  stretchX?: number;
  stretchY?: number;
  bend?: number;
  noise?: number;
};
export type ImageTransitionSource = { id: string; name: string; src: string };
export type ImageTransitionShot = {
  start: ImageTransitionFraming;
  end: ImageTransitionFraming;
  hold: number;
  motion: number;
  direction: number;
  easing?: ImageTransitionEasing;
};
export type ImageTransitionStyle =
  | "dive"
  | "push"
  | "wipe"
  | "flow"
  | "dissolve";
export type ImageTransitionEasing = "smooth" | "linear" | "punch";
export type ImageTransitionSettings = {
  duration: number;
  exit: ImageTransitionPoint;
  entry: ImageTransitionPoint;
  depth: number;
  /** Higher values concentrate the deep passage nearer the seam. */
  focus?: number;
  /** Incoming detail scale and orientation at the seam, independent of departure. */
  arrivalScale?: number;
  arrivalAngle?: number;
  handoff: number;
  softness: number;
  /** Missing fields retain the original version-one tunnel. */
  style?: ImageTransitionStyle;
  angle?: number;
  distortion?: number;
  spin?: number;
  easing?: ImageTransitionEasing;
  /** Composite tunnel controls. Absent on saved scenes means the legacy renderer. */
  connection?: boolean;
  shear?: number;
  glitch?: number;
  chromatic?: number;
  stutter?: number;
  /** Half-width around the handoff, in normalized transition phase. */
  impactWidth?: number;
};
export type ImageTransitionScene = {
  version: 1;
  /** Close the last image into the first; absent preserves an open sequence. */
  loop?: boolean;
  order: string[];
  shots: Record<string, ImageTransitionShot>;
  transitions: Record<string, ImageTransitionSettings>;
  video: { fps: 30 | 60; resolution: "720p" | "1080p" };
};
export type ImageTransitionSegment = {
  kind: "image" | "transition";
  from: string;
  to: string;
  start: number;
  end: number;
};
export type ImageTransitionImageCoverage = {
  rotationMin: number;
  rotationMax: number;
  padding: number;
  stretchMinX?: number;
  stretchMinY?: number;
};
export type ImageTransitionFrame = {
  from: string;
  to: string;
  cameraA: ImageTransitionFraming;
  cameraB: ImageTransitionFraming;
  motionA: number;
  motionB: number;
  directionA: number;
  directionB: number;
  blend: number;
  time: number;
  /** Positive cycle duration makes image noise and flow periodic. */
  loopDuration?: number;
  imageCoverageA?: ImageTransitionImageCoverage;
  imageCoverageB?: ImageTransitionImageCoverage;
  effect?: {
    style: ImageTransitionStyle;
    progress: number;
    angle: number;
    distortion: number;
    spin: number;
    softness: number;
    exit: ImageTransitionPoint;
    entry: ImageTransitionPoint;
    connection?: boolean;
    spinB?: number;
    shear?: number;
    impact?: number;
    glitch?: number;
    chromatic?: number;
  };
};
export type ImageTransitionEdit = { id: string; final: boolean };
export type ImageTransitionRenderer = {
  canvas: HTMLCanvasElement;
  draw: (
    frame: ImageTransitionFrame,
    size: { width: number; height: number }
  ) => void;
  dispose: () => void;
};
