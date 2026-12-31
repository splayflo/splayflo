import type { ReactNode } from "react";
import type { NodeNamingProps, NodeState } from "@/components/NodeUI/Node";
import type { DepthLighting } from "@/components/NodeUI/presets/DepthLight/DepthLight.types";
import type {
  DepthImageSize,
  DepthStatusTone,
} from "@/components/NodeUI/presets/DepthPreviewNode/DepthPreviewNode.types";
import type { DepthConvention } from "@/components/NodeUI/presets/depthMap/types";

type InputSide = {
  handleId: string;
  wired: boolean;
  /** The wired card's name, or null while nothing is wired. */
  name: string | null;
  /** Null while nothing usable is wired. */
  src: string | null;
  /** Known from metadata before the image loads. */
  size: DepthImageSize | null;
};

export type DepthLightCardProps = {
  title?: string;
  naming?: NodeNamingProps;
  lifted?: boolean;
  /** The close button. */
  headerActions?: ReactNode;
  nodeState: NodeState;
  statusLabel?: string;
  picture: InputSide;
  depth: InputSide & {
    convention: DepthConvention;
    onConventionChange: (convention: DepthConvention) => void;
  };
  /** Trades the two wires. Absent, the card has no swap button. */
  onSwap?: () => void;
  /** Why the stage cannot draw (nothing wired, shapes differ, a wait); the pair is not loaded while it is set. */
  inputMessage: { text: string; tone: DepthStatusTone } | null;
  /** The stored lighting; null shows and renders the worked-out one. */
  lighting: DepthLighting | null;
  /** The stored lighting is not one this build would write. */
  lightingUnreadable: boolean;
  /** An edit, with the whole lighting it leads to. A gesture's writes share its key. */
  onLightingChange: (
    next: DepthLighting,
    options: { gesture?: string }
  ) => void;
  onLightingReset: () => void;
  onGestureEnd: () => void;
  playing: boolean;
  onPlayingChange: (playing: boolean) => void;
  output: { handleId: string; wired: boolean; description: string };
  frames: {
    startHandleId: string;
    endHandleId: string;
    startWired: boolean;
    endWired: boolean;
    description: string;
  };
  /** The host's problem: what stops rendering, or a wait. */
  problem: { text: string; tone: "muted" | "warning" | "danger" } | null;
  /** Why the last render failed. */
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
    /** A PNG or GIF the card made, to save. */
    onFile: (file: { blob: Blob; name: string }) => void;
  };
  /** Why the pair could not be drawn on this device (a missing file, a wrong encoding, no WebGL 2 float targets); null while it can. */
  onPairError?: (message: string | null) => void;
  /** A reader tab: everything shows, nothing edits or renders. */
  readOnly?: boolean;
  /** Hover resize within its bounds; `sized` fills the node box; `onSizeChange` at the gesture's end. */
  resizable?: boolean;
  sized?: boolean;
  onSizeChange?: () => void;
  className?: string;
};
