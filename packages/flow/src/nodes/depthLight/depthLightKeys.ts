import {
  AUTO_LIGHT_VERSION,
  DEPTH_LIGHT_DEFAULT_VIDEO,
  DEPTH_LIGHT_RENDER_VERSION,
  type DepthConvention,
  type DepthLighting,
} from "@splayflo/uikit";
import type { ImageMediaRef } from "@/nodes/parallaxScene/types";
import { fingerprintText } from "@/utils/fingerprintText";

/**
 * Names the outputs from the inputs alone, never from decoded pixels, so
 * every tab knows whether they are current before it decodes anything. The
 * frames' key hashes the two assets, the encoding, the lighting (or, with
 * none stored, a marker for Auto's rule) with the video's size, and the
 * renderer's version; the video's key adds its timing and rate. Names do not
 * count.
 */
export function depthLightKeys({
  picture,
  depth,
  convention,
  lighting,
}: {
  picture: ImageMediaRef;
  depth: ImageMediaRef;
  convention: DepthConvention;
  lighting: DepthLighting | null;
}): { framesKey: string; renderKey: string } {
  const inputs = {
    version: DEPTH_LIGHT_RENDER_VERSION,
    picture: picture.assetId,
    depth: depth.assetId,
    convention,
  };
  const video = lighting?.video ?? DEPTH_LIGHT_DEFAULT_VIDEO;
  const look = lighting
    ? { ...lighting, video: undefined }
    : { workedOut: AUTO_LIGHT_VERSION };
  const frames = { ...inputs, look, resolution: video.resolution };
  return {
    framesKey: fingerprintText(JSON.stringify(frames)),
    renderKey: fingerprintText(JSON.stringify({ ...frames, video })),
  };
}
