export type ParallaxAspect = "9:16" | "16:9" | "1:1" | "4:5";
/** "auto" follows the preset nearest the painting's shape until a person picks one. */
export type SceneAspect = "auto" | ParallaxAspect;
/** Short side of the export: 720 or 1080 pixels. */
export type ParallaxResolution = "720p" | "1080p";
export type ParallaxFps = 24 | 25 | 30 | 60;
export type ParallaxEasing = "linear" | "smooth" | "cruise";
export type ParallaxLoop = "once" | "ping-pong";
export type SceneMoment = "start" | "end";

export type ParallaxSize = { width: number; height: number };
export type ParallaxPoint = { x: number; y: number };
/** A box in whole pixels: its top-left and size. */
export type PixelBox = { x: number; y: number; width: number; height: number };

/**
 * One camera keyframe. Position is in meters from home (x right, y up, z
 * forward); aim is the frame center's offset from the painting's center in
 * fractions of its width and height; zoom is the lens over the painting's lens.
 */
export type CameraKey = {
  x: number;
  y: number;
  z: number;
  aimX: number;
  aimY: number;
  zoom: number;
};
export type SceneCamera = { start: CameraKey; end: CameraKey };

/** A place in the world in meters: the center of a thing's visible pixels. */
export type WorldPlace = { x: number; y: number; z: number };

/** The node's settings (`data.move`). */
export type SceneMove = {
  version: 3;
  aspect: SceneAspect;
  resolution: ParallaxResolution;
  fps: ParallaxFps;
  /** Seconds one way; there and back plays twice this. */
  duration: number;
  easing: ParallaxEasing;
  /** Seconds of speeding up and of slowing down for `cruise`. */
  ramp: number;
  loop: ParallaxLoop;
  /** The lens the painting was framed with, in mm on a 36 mm long side. */
  paintingLens: number;
  /** Meters the depth map's nearest and farthest layers map to. */
  nearest: number;
  farthest: number;
  camera: SceneCamera;
};

/** A scene layer's wire (`edge.data.parallaxLayer`). */
export type SceneLayerSettings = {
  version: 1;
  /** Meters from the home camera; null takes it from the depth map or the order. */
  distance: number | null;
};

/** A moving thing's wire (`edge.data.parallaxObject`). */
export type SceneObjectSettings = {
  version: 1;
  /** Visible width in meters; null is the default size. */
  size: number | null;
  /** Its place at each moment; null is its default place. */
  start: WorldPlace | null;
  end: WorldPlace | null;
};

/** `layerKind`'s answer: the reference's shape, or another. */
export type LayerKind = "aligned" | "sprite";
/** Where a scene layer's distance came from. */
export type DistanceSource = "depth" | "order" | "between" | "manual";

export type DepthIssue =
  | "shape"
  | "notSpectral"
  | "notGray"
  | "flat"
  | "oneLayer"
  | "unreadable";

/** A decoded image: an ImageBitmap in the app, a canvas in stories and tests. */
export type SceneBitmap = CanvasImageSource & {
  readonly width: number;
  readonly height: number;
};

type LoadedRowBase = {
  /** The wire's edge id. */
  key: string;
  /** 1-based wire rank, as the card numbers the row. */
  index: number;
  name: string;
  image: SceneBitmap;
};
export type LoadedLayer = LoadedRowBase & {
  kind: "layer";
  otherShape: boolean;
  /** Every pixel opaque: it hides everything behind it. */
  solid: boolean;
  /** One alpha value per pixel at `alphaSize`: the analysis read, kept for the gap check and hit tests. */
  alpha: ArrayLike<number>;
  alphaSize: ParallaxSize;
};
export type LoadedObject = LoadedRowBase & {
  kind: "object";
  /** Its visible pixels, in its own pixels. */
  visible: PixelBox;
  /** One alpha value per pixel at `alphaSize`, for grabbing. */
  alpha: ArrayLike<number>;
  alphaSize: ParallaxSize;
};
export type LoadedRow = LoadedLayer | LoadedObject;
export type LoadedScene = {
  painting: ParallaxSize;
  /** Front to back, excluded rows left out. */
  rows: readonly LoadedRow[];
  /** Per row, the depth map's share; null for objects and rows it cannot measure. Null when no map is used. */
  depthShares: readonly (number | null)[] | null;
  depthIssue: DepthIssue | null;
};

/** The shared geometry of a frame: the world is pinned to the painting, whatever the output's shape. */
export type FrameView = {
  painting: ParallaxSize;
  /** The export's size; a preview draws the same shape at its own size. */
  output: ParallaxSize;
  /** The largest output-shaped frame inside the painting, in painting pixels: the frame at zoom 1. */
  base: ParallaxSize;
  /** The painting lens as a focal length in painting pixels. */
  focal: number;
};

export type FrameLayer = LoadedLayer & {
  /** Meters from the home camera. */
  distance: number;
  distanceSource: DistanceSource;
};
export type FrameObject = LoadedObject & {
  /** Visible width in meters. */
  size: number;
  start: WorldPlace;
  end: WorldPlace;
};
/** A moving thing's settings with every field resolved: what the editor writes back. */
export type ThingRecord = Pick<FrameObject, "size" | "start" | "end">;

/** Everything one frame of the move needs. */
export type SceneFrame = {
  view: FrameView;
  /** Front to back, in wire order. */
  layers: readonly FrameLayer[];
  objects: readonly FrameObject[];
  camera: SceneCamera;
  /** No usable depth map: pointing and lens work, the camera's position does not. */
  cameraLocked: boolean;
};

export type GapEdge = "top" | "bottom" | "left" | "right" | "inside";
export type ClipGap = {
  /** Seconds on the export timeline. */
  from: number;
  to: number;
  edges: readonly GapEdge[];
};

export type ParallaxExportFormat = "mp4" | "gif";
export type ParallaxExportFile = {
  blob: Blob;
  format: ParallaxExportFormat;
  name: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  durationMs: number;
};

/** One still frame of the clip, as a PNG. */
export type ParallaxStillFile = {
  blob: Blob;
  width: number;
  height: number;
};
/** The clip's Start and End frames. */
export type ParallaxSceneFrames = {
  start: ParallaxStillFile;
  end: ParallaxStillFile;
};

/** One edit the card or the editor asks its host to make. */
export type SceneEdit =
  | { kind: "move"; move: SceneMove }
  | { kind: "layer"; key: string; layer: SceneLayerSettings }
  | { kind: "object"; key: string; object: SceneObjectSettings };
export type SceneEditOptions = {
  /** Edits carrying the same gesture are one undo step. */
  gesture?: string;
};

/** Where a picture was when full screen opened: its moment, its playhead and its selection. */
export type SceneOpening = {
  moment: SceneMoment | null;
  time: number;
  selected: string | null;
};
