import type * as React from "react";
import type { NodeNamingProps, NodeState } from "../../Node";

export type MediaNodeKind = "image" | "audio" | "video";
export type MediaNodePhase = "empty" | "loading" | "ready" | "error";

export type MediaNodeMeta = {
  name: string;
  size: number;
  width?: number;
  height?: number;
  durationMs?: number;
};

export type MediaNodeProps = {
  title: string;
  naming?: NodeNamingProps;
  kind: MediaNodeKind;
  phase: MediaNodePhase;
  onFiles: (files: File[]) => void;
  accept: string;
  state?: NodeState;
  statusLabel?: string;
  hint?: string;
  src?: string;
  meta?: MediaNodeMeta;
  errorMessage?: string;
  lifted?: boolean;
  headerActions?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /** Mount React Flow's resize controls while the pointer is on the node. */
  resizable?: boolean;
  /**
   * The card holds a size the user dragged, so it fills the node element and
   * the preview grows with it. False is the hugging card, which is as tall as
   * its content and caps the preview on its own.
   */
  sized?: boolean;
  /** End of a resize gesture, with the size the card came to rest at. */
  onSizeChange?: (size: { width: number; height: number }) => void;
};
