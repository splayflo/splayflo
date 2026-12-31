import type { ReactNode } from "react";
import type { NodeNamingProps } from "@/components/NodeUI/Node";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";
import type { StageSize } from "@/components/NodeUI/presets/StageFrame/types";
import type { StageStatusTone } from "@/components/NodeUI/presets/StageStatus/types";

export type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";

export type DepthPreviewSpeed = "mellow" | "normal" | "fast";

/** The closed path the view travels once per loop; it ends where it starts. */
export type DepthLoopMotion = "sway" | "orbit" | "eight";

export type DepthExportFormat = "mp4" | "gif";

/** One encoded loop, ready to save. */
export type DepthExportFile = {
  blob: Blob;
  format: DepthExportFormat;
  name: string;
  width: number;
  height: number;
  fps: number;
  frameCount: number;
  durationMs: number;
};

export type DepthImageSize = StageSize;

/** How the stage reads while it has no paired images to draw. */
export type DepthStatusTone = StageStatusTone;

export type DepthPreviewInput = {
  src: string;
  name: string;
  width?: number;
  height?: number;
  /** Same ID means the same source frame AND crop. Supplied by the host. */
  pairId: string;
};

export type DepthPreviewNodeProps = {
  original?: DepthPreviewInput;
  depth?: DepthPreviewInput;
  convention: DepthConvention;
  onConventionChange?: (convention: DepthConvention) => void;
  /** 0–100; maximum displacement is 6% of the source image per axis. */
  strength: number;
  onStrengthChange: (strength: number) => void;
  onStrengthCommit?: () => void;
  speed: DepthPreviewSpeed;
  onSpeedChange: (speed: DepthPreviewSpeed) => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  motion: DepthLoopMotion;
  onMotionChange: (motion: DepthLoopMotion) => void;
  /** An exported loop to save. Absent, the card has no Download. */
  onExportFile?: (file: DepthExportFile) => void;
  title?: string;
  naming?: NodeNamingProps;
  lifted?: boolean;
  originalConnected?: boolean;
  depthConnected?: boolean;
  /**
   * Pixel size of each connected image, known from its metadata before the
   * image itself loads. Shapes the status box and catches mismatched pairs early.
   */
  originalSize?: DepthImageSize;
  depthSize?: DepthImageSize;
  /** Headline for the stage while it cannot draw: a few words. */
  inputMessage?: string;
  /** One optional line under the headline: the numbers, or what to do. */
  inputDetail?: string;
  inputTone?: DepthStatusTone;
  /** Mount React Flow's resize controls while the pointer is on the node. */
  resizable?: boolean;
  /**
   * The card holds a size the user dragged, so it fills the node element and
   * the stage grows with it. False is the hugging card, whose stage is capped.
   */
  sized?: boolean;
  /** End of a resize gesture, with the size the card came to rest at. */
  onSizeChange?: (size: DepthImageSize) => void;
  /** Trades the two wires: what feeds Original feeds Depth, and back. */
  onSwapInputs?: () => void;
  headerActions?: ReactNode;
  className?: string;
};

export type DepthPreviewStatus =
  | { phase: "loading" }
  | { phase: "ready" }
  | { phase: "error"; message: string };
