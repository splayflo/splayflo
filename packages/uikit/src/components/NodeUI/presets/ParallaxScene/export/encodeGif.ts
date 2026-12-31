// gifenc ships no types. The reference makes every project that compiles this
// file (the apps compile UIKit's source) see the declaration beside it.
/// <reference path="./gifenc.d.ts" />
import { applyPalette, GIFEncoder, quantize } from "gifenc";
import {
  GIF_DITHER_AMPLITUDE,
  GIF_MAX_COLORS,
  GIF_PALETTE_PIXEL_STRIDE,
} from "@/components/NodeUI/presets/ParallaxScene/constants";
import { orderedDither } from "@/components/NodeUI/presets/ParallaxScene/utils/orderedDither";
import { samplePixels } from "@/components/NodeUI/presets/ParallaxScene/utils/samplePixels";
import type { FrameSink, SinkOptions } from "./types";

/**
 * A looping GIF. One palette for the whole clip, chosen from frames spread
 * over the timeline, so colours do not flicker from frame to frame; each frame
 * is dithered before it is mapped to the palette.
 */
export async function openSink({
  surface,
  fps,
  paletteFrames,
}: SinkOptions): Promise<FrameSink> {
  if (paletteFrames.length === 0) {
    throw new Error("A GIF needs frames to choose its colours");
  }
  const palette = quantize(
    samplePixels(paletteFrames, GIF_PALETTE_PIXEL_STRIDE),
    GIF_MAX_COLORS
  );
  const gif = GIFEncoder();
  const delay = 1000 / fps;
  return {
    add: async (index) => {
      const pixels = surface.context.getImageData(
        0,
        0,
        surface.width,
        surface.height
      ).data;
      orderedDither(
        pixels,
        surface.width,
        surface.height,
        GIF_DITHER_AMPLITUDE
      );
      gif.writeFrame(
        applyPalette(pixels, palette),
        surface.width,
        surface.height,
        index === 0 ? { palette, delay, repeat: 0 } : { delay }
      );
    },
    finish: async () => {
      gif.finish();
      return new Blob([gif.bytes()], { type: "image/gif" });
    },
    cancel: () => Promise.resolve(),
  };
}
