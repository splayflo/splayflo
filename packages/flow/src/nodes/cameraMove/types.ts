import type { CameraMoves } from "@splayflo/uikit";
import type { ResolveSourcePayloadFn } from "@/nodes/llm/resolveLlmSocketValue/resolveLlmSocketValue";

export type CameraMoveNodeState = {
  kind: "cameraMove";
  name: string;
  nameCleared: boolean;
  camera: CameraMoves;
  /** The shot's length in seconds, 4–15, whole: the timeline's span, stated in the directions. */
  length: number;
};

export type CameraMoveNodeConfig = {
  /** Emits the move as timed camera directions (Markdown). */
  textOutHandle: string;
  /** Takes an image to preview the moves on. It is only shown, never sent. */
  imageHandle: string;
  resolveSourcePayload: ResolveSourcePayloadFn;
};
