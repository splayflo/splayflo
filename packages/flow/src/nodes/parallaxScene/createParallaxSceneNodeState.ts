import { DEFAULT_SCENE_MOVE } from "@splayflo/uikit";
import type { ParallaxSceneNodeState } from "./types";

export function createParallaxSceneNodeState(): ParallaxSceneNodeState {
  return {
    kind: "parallaxScene",
    name: "",
    nameCleared: false,
    move: DEFAULT_SCENE_MOVE,
    depthConvention: "marigold-spectral",
    media: null,
    renderKey: null,
    frames: null,
    framesKey: null,
  };
}
