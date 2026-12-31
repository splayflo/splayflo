import type * as React from "react";

export type FramePresetId = "16:9" | "9:16" | "1:1" | "4:3" | "3:4" | "21:9";
export type PaletteColor =
  | "red"
  | "orange"
  | "yellow"
  | "green"
  | "blue"
  | "purple"
  | "white"
  | "black";
export type LineWidth = "thin" | "medium" | "thick";
export type TextSize = "small" | "medium" | "large";

export type CompositionPoint = { x: number; y: number };
export type CropRect = { x: number; y: number; width: number; height: number };

/**
 * A crop Transformer's box as Konva hands it to `boundBoxFunc`: absolute
 * pixels, `rotation` in radians; the corners are (x, y), then `width` along
 * the rotation and `height` across it.
 */
export type CropBox = {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};

/**
 * The crop overlay's space: the source's size, and the maps between the
 * overlay group's own units (source pixels, unflipped) and absolute pixels.
 */
export type CropSpace = {
  source: { width: number; height: number };
  toLocal: (point: CompositionPoint) => CompositionPoint;
  toAbsolute: (point: CompositionPoint) => CompositionPoint;
};
export type FrameSize = { width: number; height: number };

export type CompositionLayerSettings = {
  /** Centre, frame pixels. */
  x: number;
  y: number;
  /** Displayed width, frame pixels; > 0. Height follows the cropped aspect. */
  width: number;
  /** Degrees, about the centre. */
  rotation: number;
  flipX: boolean;
  flipY: boolean;
  /** 0..1 */
  opacity: number;
  /** Fractions of the source, in its own unflipped coordinates. */
  crop: CropRect;
  /** -1..1, 0 = unchanged. */
  brightness: number;
  contrast: number;
  saturation: number;
  hidden: boolean;
};

export type CompositionLayer = { id: string } & CompositionLayerSettings;

export type MarkBase = {
  id: string;
  color: PaletteColor;
  /** Unused by text. */
  lineWidth: LineWidth;
  note: string;
  hidden: boolean;
  /**
   * The order marks were added: `mark.add` sets it to one more than the
   * scene's largest. Tags and Directions number by it, so restacking changes
   * what is drawn on top, never a number. Absent on marks stored before it
   * existed; those are numbered first.
   */
  added?: number;
};

/** from = tail, to = head. */
export type ArrowMark = MarkBase & {
  kind: "arrow";
  from: CompositionPoint;
  to: CompositionPoint;
};
/** x, y = centre; width, height > 0; rotates about the centre. */
export type BoxMark = MarkBase & {
  kind: "rect" | "ellipse";
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
};
/** x, y = top-left of the first line, also the rotation pivot. */
export type TextMark = MarkBase & {
  kind: "text";
  x: number;
  y: number;
  text: string;
  size: TextSize;
  rotation: number;
};
/** Flat [x0, y0, x1, y1, ...], at least 2 points. */
export type StrokeMark = MarkBase & { kind: "stroke"; points: number[] };

export type CompositionMark = ArrowMark | BoxMark | TextMark | StrokeMark;
export type MarkKind = CompositionMark["kind"];

export type CompositionScene = {
  version: 1;
  frame: FramePresetId;
  background: PaletteColor | "transparent";
  /** Bottom first. */
  layers: CompositionLayer[];
  /** Bottom first; always drawn above every layer. */
  marks: CompositionMark[];
  tagsShown: boolean;
  sceneNote: string;
};

export type CompositionImageSource = {
  /** CORS-clean: blob:, data:, same-origin or CORS-enabled. */
  url: string;
  width: number;
  height: number;
};

export type CompositionImage = {
  /** Matches CompositionLayer.id. */
  id: string;
  label: string;
  /** Absent while the image has no pixels yet. */
  source?: CompositionImageSource;
};

/** The fields a mark of each kind may change; never `id` or `kind`. */
export type MarkPatch =
  | Partial<
      Pick<ArrowMark, "from" | "to" | "color" | "lineWidth" | "note" | "hidden">
    >
  | Partial<
      Pick<
        BoxMark,
        | "x"
        | "y"
        | "width"
        | "height"
        | "rotation"
        | "color"
        | "lineWidth"
        | "note"
        | "hidden"
      >
    >
  | Partial<
      Pick<
        TextMark,
        "x" | "y" | "text" | "size" | "rotation" | "color" | "note" | "hidden"
      >
    >
  | Partial<
      Pick<StrokeMark, "points" | "color" | "lineWidth" | "note" | "hidden">
    >;

export type MarkStylePatch = Partial<Pick<MarkBase, "color" | "lineWidth">>;
export type ScenePatch = Partial<
  Pick<CompositionScene, "background" | "tagsShown" | "sceneNote">
>;
export type CompositionGesture = { id: string; final: boolean };

export type CompositionAction = (
  | {
      type: "layer.update";
      id: string;
      patch: Partial<CompositionLayerSettings>;
    }
  | { type: "layer.reorder"; id: string; toIndex: number }
  | { type: "mark.add"; mark: CompositionMark }
  | { type: "mark.update"; id: string; patch: MarkPatch }
  | { type: "marks.style"; ids: string[]; patch: MarkStylePatch }
  | { type: "mark.reorder"; id: string; toIndex: number }
  | {
      type: "move";
      layerIds: string[];
      markIds: string[];
      dx: number;
      dy: number;
    }
  | { type: "remove"; layerIds: string[]; markIds: string[] }
  | { type: "frame.set"; frame: FramePresetId }
  | { type: "scene.update"; patch: ScenePatch }
) & { gesture?: CompositionGesture };

export type ColourAdjustment = Pick<
  CompositionLayerSettings,
  "brightness" | "contrast" | "saturation"
>;

export type PositionBox = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export type ListedMark = { mark: CompositionMark; number: number };

export type CompositorProps = {
  /** The overlay's title, e.g. the node's name. */
  title: string;
  scene: CompositionScene;
  images: readonly CompositionImage[];
  onAction: (action: CompositionAction) => void;
  onUndo?: () => void;
  onRedo?: () => void;
  /** Whether Undo has a step to undo. Default true. */
  canUndo?: boolean;
  /** Whether Redo has a step to redo. Default true. */
  canRedo?: boolean;
  /**
   * Asked first for every key the editor handles; returning true consumes it.
   * The Compose node passes its object history's `handleKey`, which also takes
   * Cmd+Y and finds Z by its physical key on other layouts.
   */
  onHistoryKey?: (event: KeyboardEvent) => boolean;
  onClose: () => void;
  readOnly?: boolean;
  /** Passed to EditorOverlay's footer; stories put their controls here. */
  footer?: React.ReactNode;
};

export type CompositorTool =
  | "select"
  | "pan"
  | "pen"
  | "arrow"
  | "rect"
  | "ellipse"
  | "text";

export type CompositorSelection = { layerIds: string[]; markIds: string[] };

/** Screen = frame × scale + (x, y). */
export type StageView = { scale: number; x: number; y: number };

export type DrawStyle = {
  color: PaletteColor;
  lineWidth: LineWidth;
  textSize: TextSize;
};

export type TextDraft = {
  /** null while placing a new text mark. */
  markId: string | null;
  x: number;
  y: number;
  text: string;
  size: TextSize;
  color: PaletteColor;
  rotation: number;
};

export type RenderType = "image/webp" | "image/png";

export type FontRequest = { text: string; sizePx: number };

export type DrawnLayer = {
  layer: CompositionLayer;
  source: CompositionImageSource;
  element: HTMLImageElement;
};

export type DrawInput = {
  scene: CompositionScene;
  /** Visible layers only, bottom first, every one with pixels. */
  layers: DrawnLayer[];
  marks: boolean;
  type: RenderType;
};

export type DraftShape = {
  tool: "pen" | "arrow" | "rect" | "ellipse";
  start: CompositionPoint;
  current: CompositionPoint;
  /** Pen only: flat points so far. */
  points: number[];
};
