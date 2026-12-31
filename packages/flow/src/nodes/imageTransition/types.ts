import type {
  exportImageTransitionFrames,
  exportImageTransitionVideo,
  ImageTransitionScene,
} from "@splayflo/uikit";
import type {
  ImageMediaRef,
  ResolveDatatype,
  ResolveSourcePayload,
  SceneFrames,
  VideoMediaRef,
} from "@/nodes/parallaxScene/types";

export type ImageTransitionNodeState = {
  kind: "imageTransition";
  name: string;
  nameCleared: boolean;
  scene: ImageTransitionScene | null;
  media: VideoMediaRef | null;
  renderKey: string | null;
  frames: SceneFrames | null;
  framesKey: string | null;
};
export type ImageTransitionNodeConfig = {
  inHandle: string;
  outHandle: string;
  startFrameHandle: string;
  endFrameHandle: string;
  resolveSourcePayload: ResolveSourcePayload;
  resolveDatatype?: ResolveDatatype;
  handleDatatypes: Readonly<Record<string, string>>;
  exportVideo?: typeof exportImageTransitionVideo;
  exportFrames?: typeof exportImageTransitionFrames;
};
export type ImageTransitionInput = {
  id: string;
  name: string;
  image: ImageMediaRef;
};
export type ImageTransitionPlan =
  | { kind: "empty"; message: string }
  | { kind: "blocked" | "waiting"; message: string }
  | {
      kind: "ready";
      scene: ImageTransitionScene;
      images: ImageTransitionInput[];
      key: string;
    };
