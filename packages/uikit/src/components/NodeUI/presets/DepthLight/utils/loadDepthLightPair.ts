import type { DepthLightField } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import { decodeDepthValues } from "@/components/NodeUI/presets/depthMap/decodeDepthValues";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import { loadStageImage } from "@/components/NodeUI/presets/utils/loadStageImage";
import { meanLuminance } from "./meanLuminance";

export type DepthLightPair = {
  image: HTMLImageElement;
  raw: DepthLightField;
  /** The picture's average brightness, 0–1, which Auto sets Ambient from. */
  luminance: number;
};

type PairDeps = {
  loadImage: typeof loadStageImage;
  readPixels: (
    image: HTMLImageElement,
    width: number,
    height: number
  ) => Uint8ClampedArray;
};

/** Width the picture is shrunk to before its brightness is averaged. */
const LUMINANCE_SAMPLE_WIDTH = 64;

function readCanvasPixels(
  image: HTMLImageElement,
  width: number,
  height: number
): Uint8ClampedArray {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) {
    throw new Error("Could not read the image.");
  }
  context.drawImage(image, 0, 0, width, height);
  return context.getImageData(0, 0, width, height).data;
}

/** Loads a picture and its depth map, decodes the map at full precision and samples the picture's brightness. */
export async function loadDepthLightPair(
  pictureSrc: string,
  depthSrc: string,
  convention: DepthConvention,
  signal: AbortSignal,
  deps: Partial<PairDeps> = {}
): Promise<DepthLightPair> {
  const loadImage = deps.loadImage ?? loadStageImage;
  const readPixels = deps.readPixels ?? readCanvasPixels;
  signal.throwIfAborted();
  const [image, map] = await Promise.all([
    loadImage(pictureSrc, signal),
    loadImage(depthSrc, signal),
  ]);
  signal.throwIfAborted();
  const values = decodeDepthValues(
    readPixels(map, map.naturalWidth, map.naturalHeight),
    convention
  );
  const sampleWidth = Math.min(LUMINANCE_SAMPLE_WIDTH, image.naturalWidth);
  const sampleHeight = Math.max(
    1,
    Math.round((sampleWidth * image.naturalHeight) / image.naturalWidth)
  );
  return {
    image,
    raw: { values, width: map.naturalWidth, height: map.naturalHeight },
    luminance: meanLuminance(readPixels(image, sampleWidth, sampleHeight)),
  };
}
