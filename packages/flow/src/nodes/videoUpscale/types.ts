import type { MediaRef } from "@/assets/types";
import type { GenerationNodeTransport } from "@/nodes/llm/generation/types";
import type { MediaJobAdapter } from "@/nodes/llm/types";
import type { FlowLlmCompletion } from "@/stores/flowLlmCompletions";
import type { FlowRunResult } from "@/stores/flowRuns";

export type UpscaleSizeMode = "resolution" | "scale";

/** What the person chose. An absent key takes fal's default. */
export type VideoUpscaleSettings = {
  sizeMode?: UpscaleSizeMode;
  targetResolution?: string;
  /** Gemini has its own resolution choice. ByteDance retains its last size mode and values. */
  geminiResolution?: string;
  scaleRatio?: number;
  targetFps?: number;
  enhancementTier?: string;
  enhancementPreset?: string;
  fidelity?: string;
  bitDepth?: number;
};

/** Every setting with fal's default filled in; a ratio stays unset until chosen. */
export type EffectiveUpscaleSettings = {
  sizeMode: UpscaleSizeMode;
  targetResolution: string;
  scaleRatio: number | undefined;
  targetFps: number;
  enhancementTier: string;
  enhancementPreset: string;
  fidelity: string;
  bitDepth: number;
};

export type VideoMediaRef = Extract<MediaRef, { kind: "video" }>;

export type VideoUpscaleNodeState = {
  kind: "videoUpscale";
  name: string;
  nameCleared: boolean;
  modelRef: string;
  settings: VideoUpscaleSettings;
  /** The selected version's video. System-written, outside undo, per device. */
  media: VideoMediaRef | null;
};

export type UpscaleCostEstimate =
  | { kind: "price"; usd: number }
  | { kind: "unpublished"; reason: string };

export type UpscaleStatus = { tone: "danger" | "muted"; text: string };

export type ResolveSourcePayload = (
  sourceNode: { id: string; data: Record<string, unknown> },
  sourceHandle: string | null | undefined,
  runs: Record<string, FlowRunResult>,
  completions: Record<string, FlowLlmCompletion>
) => unknown;

export type VideoUpscaleNodeConfig = {
  generation?: GenerationNodeTransport;
  inHandle: string;
  outHandle: string;
  adapter: MediaJobAdapter;
  resolveSourcePayload: ResolveSourcePayload;
  /** Reads a video's frame rate for display; null when it cannot. */
  readVideoFrameRate: (blob: Blob) => Promise<number | null>;
  notify: (message: string) => void;
};
