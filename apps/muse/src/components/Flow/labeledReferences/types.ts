export type MeasureText = (
  text: string,
  fontSizePx: number
) => { width: number; capHeight: number };

export type LabelFrameLine = { text: string; x: number; baselineY: number };

export type LabelFramePlan = {
  /** Upscale factor applied to the source picture (1 when it is wide enough). */
  scale: number;
  picture: { x: number; y: number; width: number; height: number };
  output: { width: number; height: number };
  border: number;
  bar: number;
  keyline: number;
  fontSize: number;
  lines: readonly LabelFrameLine[];
};

export type LabelFrameRefusal = { refused: "too-long" };

/** The largest output a model takes for a reference, where it says so. */
export type FrameFit = { maxWidth?: number; maxHeight?: number };
