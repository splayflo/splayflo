import { type DepthLighting, readDepthLighting } from "@splayflo/uikit";
import { readSceneData } from "@/nodes/parallaxScene/readSceneData";

/** The node's own data, typed. */
export function readDepthLightData(data: Record<string, unknown>): {
  lighting: DepthLighting | null;
  lightingUnreadable: boolean;
  depthConvention: ReturnType<typeof readSceneData>["depthConvention"];
  media: ReturnType<typeof readSceneData>["media"];
  renderKey: string | null;
  frames: ReturnType<typeof readSceneData>["frames"];
  framesKey: string | null;
} {
  const { lighting, unreadable } = readDepthLighting(data.lighting);
  const { depthConvention, media, renderKey, frames, framesKey } =
    readSceneData(data);
  return {
    lighting,
    lightingUnreadable: unreadable,
    depthConvention,
    media,
    renderKey,
    frames,
    framesKey,
  };
}
