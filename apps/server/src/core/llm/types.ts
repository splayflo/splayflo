import type {
  HostId,
  LlmModality,
  ModelSummary,
  RoutePolicy,
} from "@splayflo/models";
import type { ModelMessage } from "ai";
import type { LlmImageJobProvider } from "@/core/llm/imageJobs/types";
import type { LlmVideoProvider } from "@/core/llm/video/types";
import type { ProviderId } from "./provider";

/** Claude's `output_config.effort` levels. */
export type AnthropicEffort = "low" | "medium" | "high" | "xhigh" | "max";

/** OpenAI's reasoning effort levels, as Vercel AI Gateway and OpenRouter take them. */
export type OpenAiEffort = "none" | "low" | "medium" | "high" | "xhigh" | "max";

export type TextRequest = {
  /** Server-owned accepted metadata, never a client provider-options object. */
  contractRoute?: {
    host: HostId;
    policy: RoutePolicy;
    acceptsImages: boolean;
    /** An admitted effort setting of a Claude contract. */
    effort?: AnthropicEffort;
    /** An admitted effort setting of an `openai/` contract on Vercel or OpenRouter. */
    openaiEffort?: OpenAiEffort;
    /** Set for a conversation; its id goes in the host's session header. */
    conversation?: { sessionId: string };
  };
  model: string;
  prompt?: string;
  messages?: ModelMessage[];
  system?: string;
  maxOutputTokens?: number;
  temperature?: number;
  topP?: number;
  frequencyPenalty?: number;
  presencePenalty?: number;
  seed?: number;
};

/**
 * What a host said about one call's bill, as it returned it with the call:
 * never computed and never assumed. A failed or cancelled call keeps what
 * the host reported, if anything.
 */
export type HostCost = {
  /** USD the host reported for this call; absent means unknown. */
  costUsd?: number;
  /** The host's own id for the call. */
  hostRequestId?: string;
};

/**
 * One step of an AI SDK call as a cost reader sees it: a `StepResult` from
 * `generateText`, or a `finish-step` part of a stream. The SDK puts each
 * step's `providerMetadata` there; a stream's final `finish` part has none.
 */
export type CostStep = { providerMetadata?: unknown; response?: unknown };

export type TokenUsage = {
  inputTokens?: number;
  outputTokens?: number;
  totalTokens?: number;
  /** Input tokens served from the provider's prompt cache. */
  cacheReadTokens?: number;
  /** Input tokens written to the provider's prompt cache. */
  cacheWriteTokens?: number;
};

export type TextResult = {
  text: string;
  finishReason?: string;
  usage?: TokenUsage;
  providerMetadata?: Record<string, unknown>;
  response?: Record<string, unknown>;
  /** The host's bill for the call, summed over its steps. */
  cost?: HostCost;
};

/** `done` is terminal and produces no bytes; the route consumes it. */
export type StreamPart =
  | { type: "text"; text: string }
  | { type: "reasoning"; text: string }
  | { type: "error"; message: string }
  | {
      type: "done";
      text: string;
      finishReason?: string;
      usage?: TokenUsage;
      /** The host's bill, summed over the stream's `finish-step` parts. */
      cost?: HostCost;
    };

export type ImageRequest = {
  model: string;
  prompt: string;
  images?: readonly string[];
  mask?: string;
  aspectRatio?: string;
  /** Renamed from `resolution` - matches the vocabulary the provider uses. */
  imageSize?: string;
  quality?: string;
  outputFormat?: string;
  seed?: number;
  /** Aborts when the caller goes away; a queued provider cancels its job. */
  signal?: AbortSignal;
};

/** A feature the provider dropped rather than failed on. */
export type ImageWarning = { feature: string; details?: string };

/** Modalities this fetch resolved. Always contains the requested one. */
export type CatalogFetchResult = Partial<Record<LlmModality, ModelSummary[]>>;

/** Injectable so catalog tests never hit the network. */
export type CatalogFetch = (
  input: string | Request | URL,
  init?: RequestInit
) => Promise<Response>;

export type LlmProvider = {
  id: ProviderId;
  fetchCatalog(
    modality: LlmModality,
    fetchFn?: CatalogFetch
  ): Promise<CatalogFetchResult>;
  generateText(req: TextRequest): Promise<TextResult>;
  streamText(
    req: TextRequest,
    /** An execution signal supplied by a detached worker. */
    abortSignal?: AbortSignal
  ): Promise<ReadableStream<StreamPart>>;
  video: LlmVideoProvider;
  imageJobs: LlmImageJobProvider;
  /** 3D model jobs, in the shape of a video port: one file out, queued or in one call. */
  audioJobs?: LlmVideoProvider;
  modelJobs: LlmVideoProvider;
};
