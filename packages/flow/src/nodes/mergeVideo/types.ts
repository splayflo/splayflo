import type { ComponentType } from "react";
import type { MediaRef } from "@/assets/types";
import type { ObjectHistoryBinding } from "@/canvasHistory/useObjectHistoryBinding";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";
import type { EDIT_EASING } from "./constants";

export type SpeedPoint = {
  frame: number;
  speed: number;
  easing: keyof typeof EDIT_EASING;
};
export type ClipEdit = {
  audioMuted?: boolean;
  /** Signed output frames. Positive values delay the sound. */
  audioOffset?: number;
  head: number;
  tail: number;
  points: readonly SpeedPoint[];
};
export type AudioMediaRef = Extract<MediaRef, { kind: "audio" }>;
/** A split may expose just part of a linear fade. Measure from the faded edge. */
type FadeRamp = { elapsedSeconds: number; durationSeconds: number };
export type EditSoundCue = {
  id: string;
  track?: number;
  muted?: boolean;
  volume?: number;
  media: AudioMediaRef;
  startSeconds: number;
  sourceStartSeconds: number;
  durationSeconds: number;
  fadeInSeconds: number;
  fadeOutSeconds: number;
  fadeInRamp?: FadeRamp;
  fadeOutRamp?: FadeRamp;
};
export type EditSequenceAudio = {
  version: 1;
  tracks?: readonly { id?: string; muted: boolean }[];
  soundtrack: { media: AudioMediaRef; muted: boolean } | null;
  effects: readonly EditSoundCue[];
};
/** Placements cut the retimed source without changing the source or its wire.
 * Start and length are output frames. Offset is on the source's retimed clock. */
export type VideoPlacement = {
  id: string;
  edgeId: string;
  start: number;
  length: number;
  offset: number;
  speed: number;
  /** Source frames left out of the last speed step to keep the exact cut. */
  tailTrim?: number;
  volume: number;
  muted: boolean;
  /** Position within the available space after fitting the picture. */
  x: number;
  y: number;
  scale: number;
  opacity: number;
};
export type EditArrangement = {
  version: 1;
  /** Clock for all placement frames. Older cuts followed their first wire. */
  fps?: number;
  /** Distinguish a newly wired source from a deliberately removed clip. */
  wires: readonly string[];
  /** Bottom to top. Clips on a single track cannot overlap. */
  tracks: readonly {
    id?: string;
    hidden: boolean;
    muted: boolean;
    clips: readonly VideoPlacement[];
  }[];
};
export type RenderArrangement = {
  layout: EditArrangement;
  edgeIds: readonly string[];
};
export type ReadEditSequenceAudioResult =
  | { ok: true; audio: EditSequenceAudio }
  | { ok: false; error: string };

export type VideoEditChange =
  | { kind: "restoreDroppedFrames"; label: string }
  | { kind: "resetClipTiming"; label: string; edgeId: string }
  | { kind: "arrangement"; label: string; layout: EditArrangement | null }
  | { kind: "audio"; label: string; audio: EditSequenceAudio };

export type VideoTimelineProps = {
  clips: readonly {
    edgeId: string;
    label: string;
    assetId: string;
    edit: ClipEdit;
  }[];
  seamless: boolean;
  loop: boolean;
  readOnly: boolean;
  audio: EditSequenceAudio;
  layout?: EditArrangement;
  history?: ObjectHistoryBinding;
  output?: {
    canRender: boolean;
    rendering: boolean;
    render: () => void;
    stop: () => void;
    download?: () => void;
    current: boolean;
    error?: string;
  };
  onChange: (change: VideoEditChange) => void;
  getBlob: (assetId: string) => Promise<Blob | undefined>;
  putBlob: (blob: Blob) => Promise<string>;
};

export type JoinInputTrack = { width: number; height: number; fps: number };

export type JoinInputsCheck =
  | { ok: true; width: number; height: number; fps: number }
  | { ok: false; error: string };

export type JoinVideosResult =
  | { ok: true; blob: Blob; width: number; height: number; durationMs: number }
  | { ok: false; error: string };

/**
 * Joins whole video files in order. Expected refusals (an unreadable input,
 * a mismatch, no encoder) resolve `{ ok: false }`; it rejects when `signal`
 * aborts or decoding breaks part-way.
 */
export type JoinVideosFn = (args: {
  inputs: readonly Blob[];
  arrangement?: RenderArrangement;
  edits?: readonly ClipEdit[];
  audio?: {
    settings: EditSequenceAudio;
    getBlob: (assetId: string) => Promise<Blob | undefined>;
  };
  seamless: boolean;
  loop: boolean;
  signal: AbortSignal;
}) => Promise<JoinVideosResult>;

export type VideoMediaRef = Extract<MediaRef, { kind: "video" }>;

export type MergeVideoNodeState = {
  kind: "mergeVideo";
  name: string;
  nameCleared: boolean;
  seamless: boolean;
  loop: boolean;
  /** The joined video. System-written, outside undo. */
  media: VideoMediaRef | null;
  /** The render key `media` was made from. System-written, outside undo. */
  renderKey: string | null;
};

export type MergeVideoNodeConfig = {
  inHandle: string;
  outHandle: string;
  joinVideos: JoinVideosFn;
  Timeline?: ComponentType<VideoTimelineProps>;
  resolveSourcePayload: (
    sourceNode: { id: string; data: Record<string, unknown> },
    sourceHandle: string | null | undefined,
    runs: Record<string, FlowRunResult>,
    completions: Record<string, FlowLlmCompletion>
  ) => unknown;
  resolveDatatype?: (
    sourceNode: { id: string; data: Record<string, unknown> },
    sourceHandle: string
  ) => string | undefined;
  handleDatatypes: Readonly<Record<string, string>>;
};

/** One wire into Merge Video, in wire order. */
export type MergeVideoInput = {
  edgeId: string;
  /** 1-based rank among the live wires. */
  index: number;
  label: string;
  datatype: string;
  /** The video the source serves now; null until it has one. */
  video: VideoMediaRef | null;
  /** For a collection wire, all clips in the source's playback order. */
  clips?: readonly VideoMediaRef[];
  skipped: "datatype" | "loop" | null;
};

export type MergeVideoPlan =
  | { kind: "empty" }
  | { kind: "blocked"; error: string }
  | { kind: "waiting"; index: number }
  | {
      kind: "ready";
      videos: readonly VideoMediaRef[];
      arrangement?: RenderArrangement;
      edits?: readonly ClipEdit[];
      audio?: EditSequenceAudio;
      renderKey: string;
    };
