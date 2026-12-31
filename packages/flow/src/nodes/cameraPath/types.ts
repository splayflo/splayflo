import type { CameraKeyframe } from "@splayflo/models";
import type { ResolveSourcePayloadFn } from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";

export type CameraPathNodeState = {
  kind: "cameraPath";
  name: string;
  nameCleared: boolean;
  keyframes: CameraKeyframe[];
  /** Seconds. The keyframe times are fractions of it. */
  duration: number;
};

export type CameraPathNodeConfig = {
  /** Emits the path: `{ keyframes, duration }`. */
  outHandle: string;
  /** Emits prompt-ready camera directions as Markdown. */
  textOutHandle: string;
  /** Takes an image to stand on the stage. It only previews; it is not sent. */
  imageHandle: string;
  resolveSourcePayload: ResolveSourcePayloadFn;
};
