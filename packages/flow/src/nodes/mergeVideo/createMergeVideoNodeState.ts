import type { MergeVideoNodeState } from "./types";

export function createMergeVideoNodeState(): MergeVideoNodeState {
  return {
    kind: "mergeVideo",
    name: "",
    nameCleared: false,
    seamless: true,
    loop: true,
    media: null,
    renderKey: null,
  };
}
