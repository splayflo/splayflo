import { createGateway, gateway } from "@ai-sdk/gateway";
import { formatModelRef, type LlmModality } from "@splayflo/models";
import {
  generateText as aiGenerateText,
  streamText as aiStreamText,
  stepCountIs,
} from "ai";
import { fetchGatewayCatalog } from "@/core/llm/adapters/gateway/fetchGatewayCatalog";
import { toStreamParts } from "@/core/llm/adapters/openrouter";
import { capabilitiesFor } from "@/core/llm/catalog/capabilitiesFor";
import { MAX_REASONING_STEPS } from "@/core/llm/constants";
import { readGatewayCost } from "@/core/llm/cost/readGatewayCost";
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
import { MAX_GENERATED_MEDIA_BYTES } from "@/domains/muse/constants";
import { requireEnv } from "@/utils/requireEnv";
import { contractTextHeaders } from "./contractTextHeaders";
import { contractTextOptions } from "./contractTextOptions";
import { createGatewayImagePort } from "./image/createGatewayImagePort";
import { reasoningProviderOptions } from "./reasoningProviderOptions";
import { callExperimentalGenerateVideo } from "./video/callExperimentalGenerateVideo";
import { createGatewayVideoPort } from "./video/createGatewayVideoPort";

// Compile-time proof of the companion spec's 3.0.174 prerequisite: `videoModel`
// does not exist on @ai-sdk/gateway 2.x.
const video = createGatewayVideoPort({
  generateVideo: callExperimentalGenerateVideo,
  videoModel: (modelId) => gateway.videoModel(modelId),
  maxBytes: MAX_GENERATED_MEDIA_BYTES,
});

function client() {
  return createGateway({ apiKey: requireEnv("AI_GATEWAY_API_KEY") });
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
      ? { messages }
      : { prompt: prompt ?? "" }),
  };
}

export const gatewayProvider: LlmProvider = {
  id: "gateway",

  fetchCatalog(modality: LlmModality, fetchFn): Promise<CatalogFetchResult> {
    return fetchGatewayCatalog(modality, fetchFn);
  },

  async generateText(req: TextRequest): Promise<TextResult> {
    const result = await aiGenerateText({
      ...common(req),
      model: client()(req.model),
      timeout: 120_000,
      providerOptions: req.contractRoute
        ? contractTextOptions(req.contractRoute)
        : reasoningProviderOptions(req.model, req.maxOutputTokens ?? 4096),
      ...(req.contractRoute
        ? { maxRetries: 0, headers: contractTextHeaders(req.contractRoute) }
        : {}),
    });
    return {
      text: result.text,
      finishReason: result.finishReason,
      usage: result.usage,
      providerMetadata: result.providerMetadata,
      response: result.response,
      ...withCost(
        sumStepCosts(result.steps.map((step) => readGatewayCost(step)))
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
      providerOptions: req.contractRoute
        ? contractTextOptions(req.contractRoute)
        : reasoningProviderOptions(req.model, req.maxOutputTokens ?? 4096),
      ...(req.contractRoute
        ? { maxRetries: 0, headers: contractTextHeaders(req.contractRoute) }
        : {}),
      ...(abortSignal ? { abortSignal, maxRetries: 0 } : {}),
    });
    return Promise.resolve(toStreamParts(result.fullStream, readGatewayCost));
  },

  video,

  imageJobs: createGatewayImagePort({
    lookup: (modelId) => capabilitiesFor(formatModelRef("vercel", modelId)),
    imageModel: (modelId) => client().imageModel(modelId),
    languageModel: (modelId) => client()(modelId),
  }),

  modelJobs: noModelJobs,
};
