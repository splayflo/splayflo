import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import type { PinchMode } from "@/components/NodeUI/presets/ParallaxScene/useSceneEditor/useSceneEditor";
import type {
  CameraKey,
  DepthIssue,
  DistanceSource,
  GapEdge,
  ParallaxAspect,
  ParallaxEasing,
  ParallaxFps,
  ParallaxLoop,
  ParallaxResolution,
  ParallaxSize,
  SceneAspect,
  SceneLayerSettings,
  SceneMoment,
  SceneMove,
  SceneObjectSettings,
} from "./ParallaxScene.types";

/** Every size is even: H.264 needs even dimensions. */
export const PARALLAX_OUTPUT_SIZES = {
  "9:16": {
    "720p": { width: 720, height: 1280 },
    "1080p": { width: 1080, height: 1920 },
  },
  "16:9": {
    "720p": { width: 1280, height: 720 },
    "1080p": { width: 1920, height: 1080 },
  },
  "1:1": {
    "720p": { width: 720, height: 720 },
    "1080p": { width: 1080, height: 1080 },
  },
  "4:5": {
    "720p": { width: 720, height: 900 },
    "1080p": { width: 1080, height: 1350 },
  },
} satisfies Record<ParallaxAspect, Record<ParallaxResolution, ParallaxSize>>;

export const PARALLAX_ASPECTS = [
  "9:16",
  "16:9",
  "1:1",
  "4:5",
] satisfies readonly ParallaxAspect[];
export const SCENE_ASPECTS = [
  "auto",
  "9:16",
  "16:9",
  "1:1",
  "4:5",
] satisfies readonly SceneAspect[];
export const PARALLAX_RESOLUTIONS = [
  "720p",
  "1080p",
] satisfies readonly ParallaxResolution[];
export const PARALLAX_FPS_OPTIONS = [
  24, 25, 30, 60,
] satisfies readonly ParallaxFps[];
export const PARALLAX_EASINGS = [
  "linear",
  "smooth",
  "cruise",
] satisfies readonly ParallaxEasing[];
export const PARALLAX_LOOPS = [
  "once",
  "ping-pong",
] satisfies readonly ParallaxLoop[];
export const SCENE_MOMENTS = ["start", "end"] satisfies readonly SceneMoment[];

// The words on screen (spec, "Words on screen").
export const SHAPE_OPTIONS = [
  { value: "auto", label: "Automatic" },
  { value: "9:16", label: "9:16" },
  { value: "16:9", label: "16:9" },
  { value: "1:1", label: "1:1" },
  { value: "4:5", label: "4:5" },
] satisfies readonly { value: SceneAspect; label: string }[];
export const RESOLUTION_OPTIONS = [
  { value: "720p", label: "720p" },
  { value: "1080p", label: "1080p" },
] satisfies readonly { value: ParallaxResolution; label: string }[];
export const FRAME_RATE_OPTIONS = [
  { value: "24", label: "24" },
  { value: "25", label: "25" },
  { value: "30", label: "30" },
  { value: "60", label: "60" },
] satisfies readonly { value: string; label: string }[];
export const MOTION_OPTIONS = [
  { value: "linear", label: "Steady" },
  { value: "smooth", label: "Smooth" },
  { value: "cruise", label: "Glide" },
] satisfies readonly { value: ParallaxEasing; label: string }[];
export const PLAYS_OPTIONS = [
  { value: "once", label: "Once" },
  { value: "ping-pong", label: "There and back" },
] satisfies readonly { value: ParallaxLoop; label: string }[];
export const DEPTH_COLOR_OPTIONS = [
  { value: "marigold-spectral", label: "Spectral (red near)" },
  { value: "grayscale-near-white", label: "White near" },
  { value: "grayscale-near-black", label: "Black near" },
] satisfies readonly { value: DepthConvention; label: string }[];
export const DISTANCE_SOURCE_LABELS = {
  depth: "from the depth map",
  order: "from the order",
  between: "between its neighbors",
  manual: "set by you",
} satisfies Record<DistanceSource, string>;
export const PINCH_OPTIONS = [
  { value: "lens", label: "Lens" },
  { value: "move", label: "Move" },
] satisfies readonly { value: PinchMode; label: string }[];
export const MOMENT_LABELS = {
  start: "Start",
  end: "End",
} satisfies Record<SceneMoment, string>;
export const DEPTH_ISSUE_TEXT = {
  shape: "Depth map not used: its shape doesn't match the layers.",
  notSpectral:
    "Depth map not used: its colors aren't Spectral. Choose Black near or White near.",
  notGray: "Depth map not used: it is in color. Choose Spectral.",
  flat: "Depth map not used: it shows no near and far.",
  oneLayer:
    "Depth map not used: the scene has one layer. Wire more layers to move the camera.",
  unreadable: "Depth map not used: it could not be loaded.",
} satisfies Record<DepthIssue, string>;

/** The status line when a camera is moved and no depth map is usable; the map's reason follows when one is wired. */
export const CAMERA_NEEDS_DEPTH = "Wire a depth map to move the camera";

export const SCENE_DESCRIPTION =
  "Moves a camera through painted layers and animates objects against them, then renders a video.";
export const EMPTY_SCENE_TEXT =
  "Wire the painting's layers here, nearest first, and the things you want to move into Moving things.";

export const PARALLAX_DURATION_RANGE = { min: 1, max: 30, step: 0.5 };
export const PARALLAX_RAMP_RANGE = { min: 0, max: 5, step: 0.1 };

/** The camera at home: at the origin, looking at the painting's center, the painting's lens. */
export const HOME_KEY = {
  x: 0,
  y: 0,
  z: 0,
  aimX: 0,
  aimY: 0,
  zoom: 1,
} satisfies CameraKey;

/** The lens the painting is taken to be framed with, in mm on a 36 mm long side. */
export const DEFAULT_PAINTING_LENS = 20;
export const PAINTING_LENS_RANGE = { min: 8, max: 200, step: 1 };
/** The lens over the painting's lens. */
export const LENS_ZOOM_RANGE = { min: 0.5, max: 30 };
/**
 * Meters the depth map's nearest and farthest layers map to. Farthest
 * matches the old node's Lunch on the beam kit: its 2.81× zoom with the far
 * layer moving 35% scaled the far layer 1.63×. The same push here (3.22 m
 * from 5 m) scales a layer at 8.3 m by that much. At 1 km the far layer sat
 * still while the near one moved, and the picture came apart.
 */
export const DEFAULT_NEAREST = 5;
export const DEFAULT_FARTHEST = 8.3;
/** A scene layer's distance from the home camera, in meters. */
export const DISTANCE_RANGE = { min: 0.5, max: 100_000 };
/** Camera and moving-thing positions beyond this many meters are junk, not a move. */
export const POSITION_LIMIT = 10_000;
/** An aim beyond this many painting widths or heights is junk, not a move. */
export const AIM_LIMIT = 10;
/** A moving thing's visible width in meters. */
export const OBJECT_SIZE_RANGE = { min: 0.01, max: 100_000 };
/** Anything closer than this in front of the camera is not drawn. */
export const NEAR_M = 0.3;
/** A push toward a layer stops this far from it. */
export const PUSH_MIN_M = 1;
/** The sensor's long side: a lens in mm is a 36 mm-frame lens. */
export const SENSOR_LONG_SIDE_MM = 36;

export const DEFAULT_SCENE_MOVE = {
  version: 3,
  aspect: "auto",
  resolution: "720p",
  fps: 30,
  duration: 7,
  easing: "cruise",
  ramp: 1,
  loop: "once",
  paintingLens: DEFAULT_PAINTING_LENS,
  nearest: DEFAULT_NEAREST,
  farthest: DEFAULT_FARTHEST,
  camera: { start: HOME_KEY, end: HOME_KEY },
} satisfies SceneMove;

export const DEFAULT_LAYER_SETTINGS = {
  version: 1,
  distance: null,
} satisfies SceneLayerSettings;

export const DEFAULT_OBJECT_SETTINGS = {
  version: 1,
  size: null,
  start: null,
  end: null,
} satisfies SceneObjectSettings;

/** A moving thing opens this share of the painting's width, or this share of its height, whichever is smaller. */
export const DEFAULT_OBJECT_WIDTH_SHARE = 0.35;
export const DEFAULT_OBJECT_HEIGHT_SHARE = 0.4;
/** Where the first, second and third moving things open across the painting. */
export const DEFAULT_OBJECT_XS = [0.5, 0.25, 0.75] satisfies readonly number[];

/** Arrow keys move the camera or an object this share of the frame; Shift the larger step. */
export const NUDGE_FRAME_SHARE = 0.01;
export const NUDGE_FRAME_SHARE_LARGE = 0.05;
/** `+` and `-` change the lens, or the selected thing's distance, by this share. */
export const ZOOM_KEY_STEP = 0.05;
/** Key presses, and wheel events, with no pause longer than this are one undo step. */
export const KEY_GESTURE_IDLE_MS = 1000;
/** A press that never moves farther than this many screen pixels is a tap. */
export const TAP_SLOP_PX = 4;
/** A scroll multiplies the lens by `exp(−deltaY × this)`, and a push's factor the same (Mise's lens rate). */
export const LENS_WHEEL_RATE = 0.0015;
/** A scroll over the selected thing multiplies its distance by `exp(deltaY × this)` (Mise's rate). */
export const DEPTH_WHEEL_RATE = 0.002;
/** A trackpad pinch (a wheel event with ctrlKey) is a factor of `exp(−deltaY × this)`. */
export const PINCH_WHEEL_RATE = 0.01;

/** Long side of the images the depth and visibility analysis reads. */
export const ANALYSIS_LONG_SIDE_PX = 512;
/** Alpha at or above this counts as opaque. */
export const OPAQUE_ALPHA = 128;
/** A layer showing fewer analysis pixels than this gets no depth share. */
export const MIN_VISIBLE_DEPTH_PIXELS = 64;

export const GAP_CHECK_LONG_SIDE_PX = 160;
export const GAP_CHECK_SAMPLES_PER_SECOND = 10;
export const GAP_CHECK_DELAY_MS = 250;
/** The check draws samples for at most this long before it lets the page paint and react. */
export const GAP_CHECK_SLICE_MS = 4;

/**
 * A 7 s, 20 fps GIF of a detailed scene measured 25.3 MB at 360 × 640,
 * 15.2 MB at 270 × 480 and 11 MB at 225 × 400: painted detail barely
 * compresses in GIF. 480 keeps a preview shareable.
 */
export const GIF_LONG_SIDE_PX = 480;
/** 50 ms per frame: exact in GIF's hundredths of a second. */
export const GIF_FPS = 20;
export const GIF_PALETTE_FRAMES = 4;
export const GIF_MAX_COLORS = 256;
/** The palette is chosen from every 16th pixel of the palette frames. */
export const GIF_PALETTE_PIXEL_STRIDE = 16;
/** Peak-to-peak size of the ordered dither, in 0–255 color steps. */
export const GIF_DITHER_AMPLITUDE = 24;

/** 8×8 Bayer threshold matrix, row-major, values 0–63. */
export const BAYER_8X8 = [
  0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36,
  14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41,
  51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23,
  61, 29, 53, 21,
] satisfies readonly number[];

/** The preview canvas never draws at more than twice the CSS size. */
export const PREVIEW_MAX_PIXEL_RATIO = 2;

/** `data-slot` of the full-screen editor's overlay; its key guard finds it by this. */
export const PARALLAX_SCENE_EDITOR_SLOT = "parallax-scene-editor";

/** fal rounds generated sizes to multiples of this; two images within it of each other's shape share it. */
export const SIZE_ROUNDING_PX = 16;

/** The order edges are listed in a gap message. */
export const GAP_EDGE_ORDER = [
  "top",
  "bottom",
  "left",
  "right",
  "inside",
] satisfies readonly GapEdge[];

/** Exported frames sit on black: video has no transparency. */
export const EXPORT_BACKGROUND = "#000000";

/**
 * A frame edge is named in a gap message when its share of empty pixels is
 * more than this part of the emptiest edge's share, so a strip along the bottom
 * reads as the bottom edge, not also the two sides it reaches.
 */
export const GAP_EDGE_SHARE = 0.5;
