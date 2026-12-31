import type { ParallaxDrawContext } from "@/components/NodeUI/presets/ParallaxScene/render/sceneDrawContext";

export type ExportContext = ParallaxDrawContext & {
  getImageData(
    sx: number,
    sy: number,
    width: number,
    height: number
  ): { data: Uint8ClampedArray };
};

/** The canvas every frame is drawn on, and what encoders read it through. */
export type FrameSurface = {
  canvas: OffscreenCanvas | HTMLCanvasElement;
  context: ExportContext;
  width: number;
  height: number;
};

export type SinkOptions = {
  surface: FrameSurface;
  fps: number;
  frameCount: number;
  /** Preserve an exact endpoint when the final frame is shorter than 1 / fps. */
  durationSeconds?: number;
  /** Optional PCM aligned to the full picture duration, starting at zero. */
  soundtrack?: AudioBuffer;
  /** RGBA frames to choose a GIF's colors from; empty for video. */
  paletteFrames: readonly Uint8ClampedArray[];
};

/** Takes the surface's current picture as frame `index`. */
export type FrameSink = {
  add(index: number): Promise<void>;
  finish(): Promise<Blob>;
  cancel(): Promise<void>;
};

export type EncoderModule = {
  openSink(options: SinkOptions): Promise<FrameSink>;
};
