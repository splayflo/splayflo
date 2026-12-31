import {
  FALLBACK_MODELS,
  type LlmModality,
  parseModelRef,
} from "@splayflo/models";
import type {
  CatalogFetchResult,
  LlmProvider,
  StreamPart,
  TextRequest,
  TextResult,
} from "@/core/llm/types";
import { createMockImagePort } from "./createMockImagePort";
import { mockAudioPort } from "./mockAudioPort";
import { mockModelPort } from "./mockModelPort";
import { mockGenerateText, mockStreamText } from "./mockText";
import { mockVideoPort } from "./mockVideo";

/**
 * Grouped from `FALLBACK_MODELS`, which is a thin list — four text models, two
 * image, one video, one audio. It is not a stand-in for the live catalog, and
 * it is reached only under `LLM_PROVIDER=mock`; the per-request flag never
 * touches `GET /api/llm/models`, which is keyless and free.
 */
function fallbackCatalog(): CatalogFetchResult {
  const grouped: CatalogFetchResult = {};
  for (const model of FALLBACK_MODELS) {
    const bucket = grouped[model.outputModality] ?? [];
    bucket.push({
      ...model,
      id: parseModelRef(model.id)?.modelId ?? model.id,
    });
    grouped[model.outputModality] = bucket;
  }
  return grouped;
}

/**
 * No `ai` SDK import and no vendor `fetch` anywhere in this module or the ones
 * it pulls in. That is the property the tests guard.
 */
export const mockProvider: LlmProvider = {
  id: "mock",
  fetchCatalog(_modality: LlmModality): Promise<CatalogFetchResult> {
    return Promise.resolve(fallbackCatalog());
  },
  generateText(req: TextRequest): Promise<TextResult> {
    return mockGenerateText(req);
  },
  streamText(req: TextRequest): Promise<ReadableStream<StreamPart>> {
    return mockStreamText(req);
  },
  video: mockVideoPort,
  imageJobs: createMockImagePort(),
  audioJobs: mockAudioPort,
  modelJobs: mockModelPort,
};
