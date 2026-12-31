import type { LlmModality } from "@splayflo/models";
import type { CatalogFetchResult, LlmProvider } from "@/core/llm/types";
import { requireEnv } from "@/utils/requireEnv";
import { createFalAudioPort } from "./createFalAudioPort";
import { createFalImagePort } from "./createFalImagePort";
import { createFalModelPort } from "./createFalModelPort";
import { createFalVideoPort } from "./createFalVideoPort";
import { createLoggedFalFetch } from "./createLoggedFalFetch";
import { fetchFalCatalog } from "./fetchFalCatalog";
import { logFal } from "./logFal";

function noTextModels(): Error {
  return Object.assign(new Error("fal has no text models"), {
    statusCode: 400,
  });
}

const apiKey = () => requireEnv("FAL_KEY");
const loggedFetch = createLoggedFalFetch(fetch, logFal);

export const falProvider: LlmProvider = {
  id: "fal",

  fetchCatalog(_modality: LlmModality, fetchFn): Promise<CatalogFetchResult> {
    return fetchFalCatalog({ fetchFn: fetchFn ?? fetch, apiKey });
  },

  generateText() {
    return Promise.reject(noTextModels());
  },

  streamText() {
    return Promise.reject(noTextModels());
  },

  video: createFalVideoPort({ fetchFn: loggedFetch, apiKey }),

  imageJobs: createFalImagePort({ fetchFn: loggedFetch, apiKey }),

  audioJobs: createFalAudioPort({ fetchFn: loggedFetch, apiKey }),
  modelJobs: createFalModelPort({ fetchFn: loggedFetch, apiKey }),
};
