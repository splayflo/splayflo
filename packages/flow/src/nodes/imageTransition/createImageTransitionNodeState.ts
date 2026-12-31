import type { ImageTransitionNodeState } from "./types";

export function createImageTransitionNodeState(): ImageTransitionNodeState {
  return {
    kind: "imageTransition",
    name: "",
    nameCleared: false,
    scene: null,
    media: null,
    renderKey: null,
    frames: null,
    framesKey: null,
  };
}
