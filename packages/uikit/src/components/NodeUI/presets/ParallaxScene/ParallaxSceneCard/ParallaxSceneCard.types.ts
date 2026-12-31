import type { ReactNode } from "react";
import type {
  NodeNamingProps,
  NodeRowFaninInput,
  NodeState,
} from "@/components/NodeUI/Node";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import type {
  LoadedScene,
  ParallaxExportFile,
  SceneEdit,
  SceneEditOptions,
  SceneLayerSettings,
  SceneMove,
  SceneObjectSettings,
} from "@/components/NodeUI/presets/ParallaxScene/ParallaxScene.types";

export type SceneView =
  | { phase: "empty" }
  | { phase: "waiting" }
  | { phase: "loading" }
  | { phase: "problem"; message: string }
  | { phase: "ready"; scene: LoadedScene };

export type SceneStatus = {
  text: string;
  tone: "muted" | "warning" | "danger";
};

export type ParallaxSceneCardProps = {
  title?: string;
  naming?: NodeNamingProps;
  lifted?: boolean;
  /** The close button. */
  headerActions?: ReactNode;
  nodeState: NodeState;
  statusLabel?: string;
  /** The painting's layers, nearest first: wire order is draw order. */
  scene: {
    handleId: string;
    rows: readonly NodeRowFaninInput[];
    onReorder?: (from: number, to: number) => void;
    onDetach?: (edgeId: string) => void;
    locked?: boolean;
  };
  /** Cut-outs placed in the world; their wire order means nothing, so they do not reorder. */
  objects: {
    handleId: string;
    rows: readonly NodeRowFaninInput[];
    onDetach?: (edgeId: string) => void;
    locked?: boolean;
  };
  depth: {
    handleId: string;
    wired: boolean;
    /** The wired card's name, or null while nothing is wired. */
    name: string | null;
    convention: DepthConvention;
    onConventionChange: (convention: DepthConvention) => void;
  };
  output: { handleId: string; wired: boolean; description: string };
  /** The Start and End frames, two image outputs rendered with the video. */
  frames: {
    startHandleId: string;
    endHandleId: string;
    startWired: boolean;
    endWired: boolean;
    description: string;
  };
  view: SceneView;
  /** Each wire's stored settings, by its key (the edge id). */
  settings: {
    layers: Readonly<Record<string, SceneLayerSettings>>;
    objects: Readonly<Record<string, SceneObjectSettings>>;
  };
  move: SceneMove;
  /** The host's problem: what stops rendering, or a wait. Shown before the scene's own warnings. */
  problem: SceneStatus | null;
  /** Why the last render failed, shown after the scene's warnings. */
  failure: string | null;
  render: {
    canRender: boolean;
    rendering: boolean;
    onRender: () => void;
    onStop: () => void;
  };
  download: {
    mp4Enabled: boolean;
    onMp4: () => void;
    /** A GIF the card encoded, to save. */
    onFile: (file: ParallaxExportFile) => void;
  };
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  /** On screen with a scene to play and motion allowed: the host may let this card play. */
  onAutoPlay?: () => void;
  onEdit: (edit: SceneEdit, options: SceneEditOptions) => void;
  onGestureEnd: () => void;
  /** Full screen: the scene's own undo keys. Absent, the card has no ⤢. */
  fullScreen?: { onHistoryKey: (event: KeyboardEvent) => boolean };
  className?: string;
};
