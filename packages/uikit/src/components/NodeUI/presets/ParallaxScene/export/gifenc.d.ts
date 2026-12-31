declare module "gifenc" {
  /** RGB or RGBA colours, each 0–255. */
  export type GifPalette = number[][];
  export type GifColorFormat = "rgb565" | "rgb444" | "rgba4444";

  /** Reduces the image's colours to at most `maxColors`. */
  export function quantize(
    rgba: Uint8Array | Uint8ClampedArray,
    maxColors: number,
    options?: { format?: GifColorFormat }
  ): GifPalette;

  /** The palette index of each pixel. */
  export function applyPalette(
    rgba: Uint8Array | Uint8ClampedArray,
    palette: GifPalette,
    format?: GifColorFormat
  ): Uint8Array;

  export type GifFrameOptions = {
    /** The first frame's palette becomes the global colour table. */
    palette?: GifPalette;
    /** Milliseconds; written in hundredths of a second. */
    delay?: number;
    /** 0 loops forever, -1 plays once. Read on the first frame only. */
    repeat?: number;
  };

  export type GifEncoderStream = {
    writeFrame(
      index: Uint8Array,
      width: number,
      height: number,
      options?: GifFrameOptions
    ): void;
    finish(): void;
    bytes(): Uint8Array<ArrayBuffer>;
  };

  export function GIFEncoder(): GifEncoderStream;
}
