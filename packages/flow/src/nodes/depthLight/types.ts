import type {
  DepthConvention,
  DepthLighting,
  exportDepthLightFrames,
  exportDepthLightVideo,
} from "@splayflo/uikit";
import type {
  ImageMediaRef,
  ResolveDatatype,
  ResolveSourcePayload,
  SceneFrames,
  VideoMediaRef,
} from "@/nodes/parallaxScene/types";

export type DepthLightNodeState = {
  kind: "depthLight";
  name: string;
  nameCleared: boolean;
  /** The stored lighting; null shows and renders what Auto picks for the pair. Synced and undoable. */
  lighting: DepthLighting | null;
  depthConvention: DepthConvention;
  /** The rendered video. System-written, outside undo, on this device only. */
  media: VideoMediaRef | null;
  /** The render key `media` was made from. System-written, outside undo. */
  renderKey: string | null;
  /** The Start and End frames. System-written, outside undo, on this device only. */
  frames: SceneFrames | null;
  /** The key `frames` were made from. System-written, outside undo. */
  framesKey: string | null;
};

export type DepthLightNodeConfig = {
  pictureHandle: string;
  depthHandle: string;
  outHandle: string;
  startFrameHandle: string;
  endFrameHandle: string;
  resolveSourcePayload: ResolveSourcePayload;
  resolveDatatype?: ResolveDatatype;
  handleDatatypes: Readonly<Record<string, string>>;
  /** Tests stand in for drawing the frames; the app leaves it out. */
  exportFrames?: typeof exportDepthLightFrames;
  /** Tests stand in for encoding; the app leaves it out. */
  exportVideo?: typeof exportDepthLightVideo;
};

export type DepthLightPlan =
  | { kind: "empty" }
  | { kind: "blocked"; error: string }
  | { kind: "waiting"; message: string }
  | {
      kind: "ready";
      picture: ImageMediaRef;
      depth: ImageMediaRef;
      /** Names the Start and End frames: the inputs and the lighting, never the video's timing. */
      framesKey: string;
      /** Names the video: the frames' inputs and the video's timing. */
      renderKey: string;
    };
