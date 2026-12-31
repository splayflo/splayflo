import type {
  CompositorSelection,
  CompositorTool,
  CropRect,
  DrawStyle,
  FramePresetId,
  FrameSize,
  LineWidth,
  MarkKind,
  PaletteColor,
  TextSize,
} from "./types";

export const FRAME_PRESETS = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "4:3": { width: 1440, height: 1080 },
  "3:4": { width: 1080, height: 1440 },
  "21:9": { width: 2520, height: 1080 },
} satisfies Record<FramePresetId, FrameSize>;

export const FRAME_PRESET_IDS = [
  "16:9",
  "9:16",
  "1:1",
  "4:3",
  "3:4",
  "21:9",
] satisfies FramePresetId[];

export const DEFAULT_FRAME: FramePresetId = "16:9";

export const PALETTE_COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "purple",
  "white",
  "black",
] satisfies PaletteColor[];

export const PALETTE_HEX = {
  red: "#e5484d",
  orange: "#f76b15",
  yellow: "#ffe629",
  green: "#30a46c",
  blue: "#0090ff",
  purple: "#8e4ec6",
  white: "#ffffff",
  black: "#111111",
} satisfies Record<PaletteColor, string>;

/** The number on a tag: white, black on yellow and white. */
export const TAG_INK_HEX = {
  red: "#ffffff",
  orange: "#ffffff",
  yellow: "#111111",
  green: "#ffffff",
  blue: "#ffffff",
  purple: "#ffffff",
  white: "#111111",
  black: "#ffffff",
} satisfies Record<PaletteColor, string>;

export const COLOUR_WORDS = {
  red: "Red",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  blue: "Blue",
  purple: "Purple",
  white: "White",
  black: "Black",
} satisfies Record<PaletteColor, string>;

/** Static Tailwind classes for text in a palette colour (the text draft). */
export const PALETTE_TEXT_CLASS = {
  red: "text-[#e5484d]",
  orange: "text-[#f76b15]",
  yellow: "text-[#ffe629]",
  green: "text-[#30a46c]",
  blue: "text-[#0090ff]",
  purple: "text-[#8e4ec6]",
  white: "text-[#ffffff]",
  black: "text-[#111111]",
} satisfies Record<PaletteColor, string>;

/** Static Tailwind classes for a palette swatch. */
export const PALETTE_SWATCH_CLASS = {
  red: "bg-[#e5484d]",
  orange: "bg-[#f76b15]",
  yellow: "bg-[#ffe629]",
  green: "bg-[#30a46c]",
  blue: "bg-[#0090ff]",
  purple: "bg-[#8e4ec6]",
  white: "bg-[#ffffff]",
  black: "bg-[#111111]",
} satisfies Record<PaletteColor, string>;

export const LINE_WIDTHS = ["thin", "medium", "thick"] satisfies LineWidth[];
export const LINE_WIDTH_PX = {
  thin: 4,
  medium: 8,
  thick: 14,
} satisfies Record<LineWidth, number>;

export const TEXT_SIZES = ["small", "medium", "large"] satisfies TextSize[];
export const TEXT_SIZE_PX = {
  small: 32,
  medium: 48,
  large: 72,
} satisfies Record<TextSize, number>;
/** Static font-size classes matching TEXT_SIZE_PX, for the text draft. */
export const TEXT_SIZE_CLASS = {
  small: "text-[32px]",
  medium: "text-[48px]",
  large: "text-[72px]",
} satisfies Record<TextSize, string>;
export const TEXT_LINE_HEIGHT = 1.2;

export const ARROW_HEAD_FACTOR = 4;

export const MARK_KINDS = [
  "arrow",
  "rect",
  "ellipse",
  "text",
  "stroke",
] satisfies MarkKind[];

export const KIND_WORDS = {
  arrow: "arrow",
  rect: "box",
  ellipse: "ellipse",
  text: "text label",
  stroke: "stroke",
} satisfies Record<MarkKind, string>;

export const MARK_PATCH_KEYS = {
  arrow: ["from", "to", "color", "lineWidth", "note", "hidden"],
  rect: [
    "x",
    "y",
    "width",
    "height",
    "rotation",
    "color",
    "lineWidth",
    "note",
    "hidden",
  ],
  ellipse: [
    "x",
    "y",
    "width",
    "height",
    "rotation",
    "color",
    "lineWidth",
    "note",
    "hidden",
  ],
  text: ["x", "y", "text", "size", "rotation", "color", "note", "hidden"],
  stroke: ["points", "color", "lineWidth", "note", "hidden"],
} satisfies Record<MarkKind, readonly string[]>;

export const COMPOSITION_LIMITS = {
  marks: 200,
  strokePoints: 2000,
  textLength: 2000,
} satisfies Record<string, number>;

export const KIND_TITLES = {
  arrow: "Arrow",
  rect: "Box",
  ellipse: "Ellipse",
  text: "Text",
  stroke: "Stroke",
} satisfies Record<MarkKind, string>;

export const TAG_DIAMETER = 40;
export const TAG_FONT_SIZE = 24;
export const STROKE_TOLERANCE = 1;
export const MARK_ID_PREFIX = "m_";
export const GESTURE_ID_PREFIX = "g_";
/** Random bytes per minted id: 16 hex characters. */
export const ID_BYTES = 8;
export const MISSING_IMAGE_LABEL = "Missing image";
/** `data-slot` of the editor's overlay; "inside the editor" means inside it. */
export const COMPOSITOR_SLOT = "compositor";

/** Quoted: the family name has spaces. Konva and `document.fonts` both take it. */
export const FONT_FAMILY = '"Google Sans Flex Variable"';

export const RENDER_QUALITY = 0.9;

export const CELL_NAMES = [
  ["upper left", "top", "upper right"],
  ["left", "centre", "right"],
  ["lower left", "bottom", "lower right"],
] satisfies string[][];

export const FULL_CROP = {
  x: 0,
  y: 0,
  width: 1,
  height: 1,
} satisfies CropRect;

/** Smallest crop side, as a fraction of the source. */
export const MIN_CROP_FRACTION = 0.01;
/** Crop edges closer than this, in source fractions, are the same edge: a box's numbers go through a matrix and back. */
export const CROP_EDGE_TOLERANCE = 1e-6;

export const ZOOM_MIN = 0.1;
export const ZOOM_MAX = 8;
export const WHEEL_ZOOM_STEP = 1.1;
/** Screen pixels left around the frame by Fit view. */
export const FIT_VIEW_MARGIN = 48;
export const SNAP_SCREEN_PX = 6;
export const MIN_DRAG_SCREEN_PX = 4;
export const ROTATION_SNAPS = [
  0, 15, 30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180, 195, 210, 225, 240,
  255, 270, 285, 300, 315, 330, 345,
] satisfies number[];
/** Tolerance, degrees, for Konva's rotation snaps while Shift is held. */
export const ROTATION_SNAP_TOLERANCE = 7.5;
/** Smallest hit width for thin lines, screen pixels. */
export const MIN_HIT_SCREEN_PX = 16;
/** Opacity of the source outside the crop box while cropping. */
export const CROP_DIM_OPACITY = 0.35;
/** Cache pixel ratio multiplier while a colour slider moves (Task 1 probe: 24.4 ms median > 16 ms). */
export const SLIDER_PREVIEW_PIXEL_RATIO = 0.5;

export const TOOL_KEYS = {
  v: "select",
  h: "pan",
  p: "pen",
  a: "arrow",
  r: "rect",
  o: "ellipse",
  t: "text",
} satisfies Record<string, CompositorTool>;

export const DRAWING_TOOLS = [
  "pen",
  "arrow",
  "rect",
  "ellipse",
  "text",
] satisfies CompositorTool[];

export const DEFAULT_DRAW_STYLE = {
  color: "red",
  lineWidth: "medium",
  textSize: "medium",
} satisfies DrawStyle;

export const LINE_WIDTH_LABELS = {
  thin: "Thin",
  medium: "Medium",
  thick: "Thick",
} satisfies Record<LineWidth, string>;

export const TEXT_SIZE_LABELS = {
  small: "Small",
  medium: "Medium",
  large: "Large",
} satisfies Record<TextSize, string>;

export const EMPTY_SELECTION: CompositorSelection = {
  layerIds: [],
  markIds: [],
};

export const CORNER_ANCHORS = [
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] satisfies string[];

export const ALL_ANCHORS = [
  "top-left",
  "top-center",
  "top-right",
  "middle-right",
  "middle-left",
  "bottom-left",
  "bottom-center",
  "bottom-right",
] satisfies string[];

/** Arrow end handles, screen pixels. */
export const HANDLE_SCREEN_RADIUS = 7;
export const OUTSIDE_FRAME_FILL = "rgba(0, 0, 0, 0.45)";
export const FRAME_OUTLINE_HEX = "#8a8a8a";
export const PLACEHOLDER_FILL_HEX = "#d4d4d4";
export const PLACEHOLDER_INK_HEX = "#555555";
export const SELECTION_HEX = "#0090ff";
/** A pen point is kept only after the pointer moves this far, screen pixels. */
export const PEN_STEP_SCREEN_PX = 1;
