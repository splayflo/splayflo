import { DEFAULT_UPSCALE_MODEL } from "./constants";
import type { VideoUpscaleNodeState } from "./types";

export function createVideoUpscaleNodeState(): VideoUpscaleNodeState {
  return {
    kind: "videoUpscale",
    name: "",
    nameCleared: false,
    modelRef: DEFAULT_UPSCALE_MODEL,
    settings: {},
    media: null,
  };
}
