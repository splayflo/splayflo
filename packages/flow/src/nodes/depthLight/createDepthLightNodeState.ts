import type { DepthLightNodeState } from "./types";

export function createDepthLightNodeState(): DepthLightNodeState {
  return {
    kind: "depthLight",
    name: "",
    nameCleared: false,
    lighting: null,
    depthConvention: "marigold-spectral",
    media: null,
    renderKey: null,
    frames: null,
    framesKey: null,
  };
}
