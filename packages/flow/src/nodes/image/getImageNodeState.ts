import type { ImageNodePhase, NodeState } from "@splayflo/uikit";
import { toMediaRef } from "@/assets/toMediaRef";
import type { MediaRef } from "@/assets/types";
import { isRecord } from "@/utils/isRecord";

type ImageNodeDataState = {
  media: MediaRef | null;
};

export function getImageNodeState(phase: ImageNodePhase): NodeState;
export function getImageNodeState(data: unknown): ImageNodeDataState;
export function getImageNodeState(
  value: unknown
): NodeState | ImageNodeDataState {
  if (typeof value === "string") {
    switch (value) {
      case "empty":
        return "idle";
      case "loading":
        return "running";
      case "ready":
        return "complete";
      case "error":
        return "error";
      default:
        return "idle";
    }
  }

  if (!isRecord(value)) {
    return { media: null };
  }
  return { media: toMediaRef(value.media ?? value.image) ?? null };
}
