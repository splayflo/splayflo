import { readImageTransitionScene } from "@splayflo/uikit/canvas-domain";
import { readSceneData } from "@/nodes/parallaxScene/readSceneData";

export function readImageTransitionData(data: Record<string, unknown>) {
  const scene = readImageTransitionScene(data.scene);
  const { media, renderKey, frames, framesKey } = readSceneData(data);
  return {
    scene,
    sceneUnreadable:
      data.scene !== undefined && data.scene !== null && scene === null,
    media,
    renderKey,
    frames,
    framesKey,
  };
}
