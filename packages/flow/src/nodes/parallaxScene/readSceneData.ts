import {
  type DepthConvention,
  readSceneMove,
  type SceneMove,
} from "@splayflo/uikit/canvas-domain";
import { toMediaRef } from "@/assets/toMediaRef";
import { isRecord } from "@/utils/isRecord";
import { readDepthConvention } from "./readDepthConvention";
import type { ImageMediaRef, SceneFrames, VideoMediaRef } from "./types";

const imageRef = (value: unknown): ImageMediaRef | null => {
  const ref = toMediaRef(value);
  return ref?.kind === "image" ? ref : null;
};

const readFrames = (value: unknown): SceneFrames | null => {
  if (!isRecord(value)) {
    return null;
  }
  const start = imageRef(value.start);
  const end = imageRef(value.end);
  return start && end ? { start, end } : null;
};

/** The node's own data, typed. */
export function readSceneData(data: Record<string, unknown>): {
  move: SceneMove;
  depthConvention: DepthConvention;
  media: VideoMediaRef | null;
  renderKey: string | null;
  frames: SceneFrames | null;
  framesKey: string | null;
} {
  const ref = toMediaRef(data.media);
  return {
    move: readSceneMove(data.move),
    depthConvention: readDepthConvention(data.depthConvention),
    media: ref?.kind === "video" ? ref : null,
    renderKey: typeof data.renderKey === "string" ? data.renderKey : null,
    frames: readFrames(data.frames),
    framesKey: typeof data.framesKey === "string" ? data.framesKey : null,
  };
}
