import type * as React from "react";
import type { NodeNamingProps, NodeState } from "../../Node";

export type ImageNodePhase = "empty" | "loading" | "ready" | "error";

export type ImageNodeMeta = {
  name: string;
  width: number;
  height: number;
  /** Bytes. */
  size: number;
};

export type ImageNodeProps = {
  title: string;
  naming?: NodeNamingProps;
  phase: ImageNodePhase;
  /** Single callback for all input paths: pick button, drop on node, paste. */
  onFiles: (files: File[]) => void;
  state?: NodeState;
  statusLabel?: string;
  hint?: string;
  /** Object URL for the ready phase. */
  src?: string;
  meta?: ImageNodeMeta;
  errorMessage?: string;
  /** Forwarded to the underlying `Node` — springs the lift shadow during drag. */
  lifted?: boolean;
  /** App-wired header actions (e.g. a close/delete button). */
  headerActions?: React.ReactNode;
  /** App-wired rows below the dropzone (e.g. the output socket row). */
  children?: React.ReactNode;
  className?: string;
};
