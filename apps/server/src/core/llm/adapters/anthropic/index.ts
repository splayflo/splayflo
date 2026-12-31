import { createAnthropic } from "@ai-sdk/anthropic";
import type { LlmModality } from "@splayflo/models";
import {
  generateText as aiGenerateText,
  streamText as aiStreamText,
  stepCountIs,
} from "ai";
import { toStreamParts } from "@/core/llm/adapters/openrouter";
import { MAX_REASONING_STEPS } from "@/core/llm/constants";
import { readAnthropicCost } from "@/core/llm/cost/readAnthropicCost";
import { sumStepCosts } from "@/core/llm/cost/sumStepCosts";
import { withCost } from "@/core/llm/cost/withCost";
import { noModelJobs } from "@/core/llm/noModelJobs";
import type {
  CatalogFetchResult,
  LlmProvider,
  StreamPart,
  TextRequest,
  TextResult,
} from "@/core/llm/types";
import type { ProviderDispatchFailure } from "@/core/llm/video/types";
import { requireEnv } from "@/utils/requireEnv";
import { contractTextOptions } from "./contractTextOptions";
import { inlineDataUrlImages } from "./inlineDataUrlImages";

function client() {
  return createAnthropic({ apiKey: requireEnv("ANTHROPIC_API_KEY") });
}

function common(req: TextRequest) {
  const {
    model,
    prompt,
    messages,
    contractRoute: _contractRoute,
    ...rest
  } = req;
  return {
    ...rest,
    ...(messages && messages.length > 0
      ? { messages: inlineDataUrlImages(messages) }
      : { prompt: prompt ?? "" }),
  };
}

function noMediaModels(): Promise<ProviderDispatchFailure> {
  return Promise.resolve({
    ok: false,
    certainty: "rejected",
    status: 400,
    error: "The Claude API has no image or video models",
  });
}

export const anthropicProvider: LlmProvider = {
  id: "anthropic",

  /**
   * The Claude API's model list carries no prices, so it is not read: the
   * picker's Claude rows come from the checked-in table (`ANTHROPIC_MODELS`)
   * through the production grant.
   */
  fetchCatalog(modality: LlmModality): Promise<CatalogFetchResult> {
    return Promise.resolve({ [modality]: [] });
  },

  async generateText(req: TextRequest): Promise<TextResult> {
    const result = await aiGenerateText({
      ...common(req),
      model: client()(req.model),
      timeout: 120_000,
      ...(req.contractRoute
        ? {
            maxRetries: 0,
            providerOptions: contractTextOptions(req.contractRoute),
          }
        : {}),
    });
    return {
      text: result.text,
      finishReason: result.finishReason,
      usage: result.usage,
      providerMetadata: result.providerMetadata,
      response: result.response,
      ...withCost(
        sumStepCosts(result.steps.map((step) => readAnthropicCost(step)))
      ),
    };
  },

  streamText(
    req: TextRequest,
    abortSignal?: AbortSignal
  ): Promise<ReadableStream<StreamPart>> {
    const result = aiStreamText({
      ...common(req),
      model: client()(req.model),
      stopWhen: stepCountIs(MAX_REASONING_STEPS),
      ...(req.contractRoute
        ? {
            maxRetries: 0,
            providerOptions: contractTextOptions(req.contractRoute),
          }
        : {}),
      ...(abortSignal ? { abortSignal, maxRetries: 0 } : {}),
    });
    return Promise.resolve(toStreamParts(result.fullStream, readAnthropicCost));
  },

  video: { kind: "synchronous", generate: noMediaModels },

  imageJobs: { kind: "synchronous", generate: noMediaModels },

  modelJobs: noModelJobs,
};
