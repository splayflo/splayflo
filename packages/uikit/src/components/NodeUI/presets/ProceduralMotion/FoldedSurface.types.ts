export type FoldedSurfacePose = {
  fold: number;
  curl: number;
  twist: number;
  wave: number;
  depth: number;
  yaw: number;
  pitch: number;
  roll: number;
  zoom: number;
  panX: number;
  panY: number;
};

export type FoldedSurfaceFrame = {
  pose: FoldedSurfacePose;
  stripes: number;
  redBand: number;
  redWidth?: number;
  time: number;
};

export type FoldedSurfaceRenderer = {
  canvas: HTMLCanvasElement;
  draw: (
    frame: FoldedSurfaceFrame,
    size: { width: number; height: number }
  ) => void;
  dispose: () => void;
};
