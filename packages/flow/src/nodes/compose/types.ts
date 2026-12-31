import type {
  CompositionLayerSettings,
  CompositionScene,
  renderComposition,
} from "@splayflo/uikit";
import type { MediaRef } from "@/assets/types";
import type { MergeWire } from "@/nodes/merge/types";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";

export type ImageMediaRef = Extract<MediaRef, { kind: "image" }>;

/** The marked and the clean image of one render. */
export type ComposeRender = { image: ImageMediaRef; clean: ImageMediaRef };

/** The scene apart from its layers: the part node data holds. */
export type ComposeSceneFields = Pick<
  CompositionScene,
  "frame" | "background" | "marks" | "tagsShown" | "sceneNote"
>;

export type ComposeNodeState = ComposeSceneFields & {
  kind: "compose";
  name: string;
  nameCleared: boolean;
  /** The last render. System-written, outside undo, on this device only. */
  render: ComposeRender | null;
  /** The render key `render` was made from. System-written, outside undo. */
  renderKey: string | null;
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

export type ComposeNodeConfig = {
  inHandle: string;
  outHandle: string;
  cleanOutHandle: string;
  directionsOutHandle: string;
  resolveSourcePayload: ResolveSourcePayload;
  resolveDatatype?: ResolveDatatype;
  handleDatatypes: Readonly<Record<string, string>>;
  /** Consume a host request to enter this composition when its inputs are ready. */
  takeEditorEntry?: (nodeId: string) => boolean;
  /** Tests stand in for drawing; the app leaves it out. */
  renderComposition?: typeof renderComposition;
};

/** A wire into compose-in, in wire order, with its stored layer settings. */
export type ComposeWire = MergeWire & {
  /** The stored settings; null when the wire has none or they do not read. */
  settings: CompositionLayerSettings | null;
  /** The wire holds settings that do not read. */
  unreadable: boolean;
  /** The picture this wire pulled (`edge.data.composeSource`); null before its first pull. */
  pulled: ImageMediaRef | null;
  /** The render key the pulled picture carries, when its source named one. */
  pulledKey: string | null;
};

export type ComposeInput = {
  edgeId: string;
  /** 1-based rank among the live wires. */
  index: number;
  label: string;
  datatype: string;
  settings: CompositionLayerSettings | null;
  unreadable: boolean;
  /** The image this layer renders: the pulled one, else the source's current one; null until there is one. */
  image: ImageMediaRef | null;
  /** The image the source serves now; null until it has one. */
  upstream: ImageMediaRef | null;
  /** The render key the source's picture carries, when it names one. */
  upstreamKey: string | null;
  /** The source serves a different picture from the pulled one: the row offers a pull. */
  changed: boolean;
  /** The source gives several images at once (a Reduce picking many). */
  several: boolean;
  skipped: "datatype" | "loop" | null;
};

export type ComposeSourceArgs = {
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

export type ComposePlan =
  | { kind: "empty" }
  | { kind: "blocked"; error: string }
  | { kind: "waiting"; message: string }
  | {
      kind: "ready";
      renderKey: string;
      scene: CompositionScene;
      inputs: readonly ComposeInput[];
    };
