import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { LlmModality } from "@splayflo/models";
import {
  generateText as aiGenerateText,
  streamText as aiStreamText,
  stepCountIs,
} from "ai";
import { fetchModelCatalog } from "@/core/llm/catalog/fetchModelCatalog";
import { MAX_REASONING_STEPS } from "@/core/llm/constants";
import { readOpenRouterCost } from "@/core/llm/cost/readOpenRouterCost";
import { sumStepCosts } from "@/core/llm/cost/sumStepCosts";
import { withCost } from "@/core/llm/cost/withCost";
import { noModelJobs } from "@/core/llm/noModelJobs";
import { readTokenUsage } from "@/core/llm/readTokenUsage";
import type {
  CatalogFetchResult,
  CostStep,
  HostCost,
  LlmProvider,
  StreamPart,
  TextRequest,
  TextResult,
} from "@/core/llm/types";
import { getErrorMessage } from "@/utils/getErrorMessage";
import { requireEnv } from "@/utils/requireEnv";
import { contractTextHeaders } from "./contractTextHeaders";
import { contractTextOptions } from "./contractTextOptions";
import { createOpenRouterImagePort } from "./image/createOpenRouterImagePort";
import { createRemoteVideoPort } from "./video/createRemoteVideoPort";

function client(contract = false) {
  return createOpenRouter({
    apiKey: requireEnv("OPENROUTER_API_KEY"),
    headers: {
      "X-Title": "SplayFlo",
    },
    ...(contract ? {} : { extraBody: { include_reasoning: true } }),
  });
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

export const openRouterProvider: LlmProvider = {
  id: "openrouter",

  async fetchCatalog(
    modality: LlmModality,
    fetchFn
  ): Promise<CatalogFetchResult> {
    return { [modality]: await fetchModelCatalog(modality, fetchFn) };
  },

  async generateText(req: TextRequest): Promise<TextResult> {
    const result = await aiGenerateText({
      ...common(req),
      model: client(req.contractRoute !== undefined)(req.model),
      timeout: 120_000,
      ...(req.contractRoute
        ? {
            maxRetries: 0,
            headers: contractTextHeaders(req.contractRoute),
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
        sumStepCosts(result.steps.map((step) => readOpenRouterCost(step)))
      ),
    };
  },

  streamText(
    req: TextRequest,
    abortSignal?: AbortSignal
  ): Promise<ReadableStream<StreamPart>> {
    const result = aiStreamText({
      ...common(req),
      model: client(req.contractRoute !== undefined)(req.model),
      stopWhen: stepCountIs(MAX_REASONING_STEPS),
      providerOptions: req.contractRoute
        ? contractTextOptions(req.contractRoute)
        : { openrouter: { include_reasoning: true } },
      ...(req.contractRoute
        ? { maxRetries: 0, headers: contractTextHeaders(req.contractRoute) }
        : {}),
      ...(abortSignal ? { abortSignal, maxRetries: 0 } : {}),
    });
    return Promise.resolve(
      toStreamParts(result.fullStream, readOpenRouterCost)
    );
  },

  video: createRemoteVideoPort({
    fetchFn: fetch,
    apiKey: () => requireEnv("OPENROUTER_API_KEY"),
  }),

  imageJobs: createOpenRouterImagePort(),

  modelJobs: noModelJobs,
};

/**
 * Maps the AI SDK stream onto the port's union. Text is accumulated so the
 * terminal `done` part can carry it — the route needs the full answer for
 * `logCompletion` and vault auto-save, which used to come from `onFinish`.
 *
 * Each `finish-step` part carries its step's `providerMetadata`, read by
 * `readStepCost` for the host this stream came from; the final `finish` part
 * carries none, so `done` gets the sum over the steps.
 */
export function toStreamParts(
  fullStream: AsyncIterable<{
    type: string;
    text?: string;
    error?: unknown;
    finishReason?: string;
    totalUsage?: unknown;
    providerMetadata?: unknown;
    response?: unknown;
  }>,
  readStepCost: (step: CostStep) => HostCost
): ReadableStream<StreamPart> {
  async function* parts(): AsyncGenerator<StreamPart> {
    let text = "";
    const stepCosts: HostCost[] = [];
    try {
      for await (const part of fullStream) {
        if (part.type === "text-delta" && typeof part.text === "string") {
          text += part.text;
          yield { type: "text", text: part.text };
        } else if (
          part.type === "reasoning-delta" &&
          typeof part.text === "string"
        ) {
          yield { type: "reasoning", text: part.text };
        } else if (part.type === "error") {
          yield { type: "error", message: getErrorMessage(part.error) };
        } else if (part.type === "finish-step") {
          stepCosts.push(readStepCost(part));
        } else if (part.type === "finish") {
          yield {
            type: "done",
            text,
            finishReason: part.finishReason,
            usage: readTokenUsage(part.totalUsage),
            ...withCost(sumStepCosts(stepCosts)),
          };
        }
      }
    } catch (error) {
      yield { type: "error", message: getErrorMessage(error) };
    }
  }

  const iterator = parts();
  let canceled = false;
  return new ReadableStream<StreamPart>({
    async pull(controller) {
      const result = await iterator.next();
      if (canceled) {
        return;
      }
      if (result.done) {
        controller.close();
      } else {
        controller.enqueue(result.value);
      }
    },
    async cancel() {
      canceled = true;
      await iterator.return(undefined);
    },
  });
}
