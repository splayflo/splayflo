import type {
  DepthConvention,
  exportScene,
  exportSceneFrames,
  ParallaxSize,
  SceneLayerSettings,
  SceneMove,
  SceneObjectSettings,
} from "@splayflo/uikit";
import type { MediaRef } from "@/assets/types";
import type { MergeWire } from "@/nodes/merge/types";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import type { SceneCacheDeps } from "./createSceneCache";

export type ImageMediaRef = Extract<MediaRef, { kind: "image" }>;
export type VideoMediaRef = Extract<MediaRef, { kind: "video" }>;
/** The clip's Start and End frames, as stored. */
export type SceneFrames = { start: ImageMediaRef; end: ImageMediaRef };
export type ParallaxSceneNodeState = {
  kind: "parallaxScene";
  name: string;
  nameCleared: boolean;
  move: SceneMove;
  depthConvention: DepthConvention;
  /** The rendered video. System-written, outside undo, on this device only. */
  media: VideoMediaRef | null;
  /** The render key `media` was made from. System-written, outside undo. */
  renderKey: string | null;
  /** The Start and End frames. System-written, outside undo, on this device only. */
  frames: SceneFrames | null;
  /** The render key `frames` were made from. System-written, outside undo. */
  framesKey: string | null;
};
export type ResolveSourcePayload = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>
) => unknown;
export type ResolveDatatype = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string
) => string | undefined;
export type ParallaxSceneNodeConfig = {
  /** Scene: the painting's layers, nearest first. */
  layersHandle: string;
  /** Moving things: cut-outs placed in the world. */
  objectsHandle: string;
  depthHandle: string;
  outHandle: string;
  startFrameHandle: string;
  endFrameHandle: string;
  resolveSourcePayload: ResolveSourcePayload;
  resolveDatatype?: ResolveDatatype;
  handleDatatypes: Readonly<Record<string, string>>;
  /** Tests stand in for decoding images; the app leaves it out. */
  sceneDeps?: Partial<SceneCacheDeps>;
  /** Tests stand in for encoding; the app leaves it out. */
  exportVideo?: typeof exportScene;
  /** Tests stand in for drawing the frames; the app leaves it out. */
  exportFrames?: typeof exportSceneFrames;
};
export type SceneSourceArgs = {
  sources: readonly {
    id: string;
    /** The node's kind: names a source that has no name of its own. */
    type?: string;
    data: Record<string, unknown>;
  }[];
  runs: Record<string, FlowRunResult>;
  completions: Record<string, FlowLlmCompletion>;
  resolveSourcePayload: ResolveSourcePayload;
  resolveDatatype?: ResolveDatatype;
  handleDatatypes: Readonly<Record<string, string>>;
};
/** A wire into Scene or Moving things, with that socket's settings from its edge. */
export type SceneWire = MergeWire & {
  settings: SceneLayerSettings | SceneObjectSettings;
};
export type SceneInput = {
  edgeId: string;
  /** 1-based rank among the live wires on its socket. */
  index: number;
  label: string;
  datatype: string;
  settings: SceneLayerSettings | SceneObjectSettings;
  /** The image the source serves now; null until it has one. */
  image: ImageMediaRef | null;
  /** The source gives several images at once (a Reduce picking many). */
  several: boolean;
  skipped: "datatype" | "loop" | null;
};
export type SceneLayerInput = Omit<SceneInput, "settings"> & {
  settings: SceneLayerSettings;
  /** Its shape is not the painting's: drawn covering it, centered. */
  otherShape: boolean;
};
export type SceneObjectInput = Omit<SceneInput, "settings"> & {
  settings: SceneObjectSettings;
};
export type SceneDepthInput = Omit<
  SceneInput,
  "index" | "settings" | "datatype"
>;
export type ScenePlan =
  | { kind: "empty" }
  | { kind: "blocked"; error: string }
  | { kind: "waiting"; message: string }
  | {
      kind: "ready";
      renderKey: string;
      painting: ParallaxSize;
      layers: readonly SceneLayerInput[];
      objects: readonly SceneObjectInput[];
      depth: ImageMediaRef | null;
      /** What keeps Render off while the scene still loads and edits; null when nothing does. */
      renderBlock: string | null;
    };
export type SceneLoadRow = {
  key: string;
  index: number;
  name: string;
  assetId: string;
  kind: "layer" | "object";
  otherShape: boolean;
};
export type SceneLoadRequest = {
  /** Changes only with an image, its shape mark, its socket or the depth map: never with a camera, distance, place or size edit. */
  key: string;
  painting: ParallaxSize;
  rows: readonly SceneLoadRow[];
  depth: { assetId: string; convention: DepthConvention } | null;
};
