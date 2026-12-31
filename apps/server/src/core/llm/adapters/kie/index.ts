import { noModelJobs } from "@/core/llm/noModelJobs";
import type { LlmProvider } from "@/core/llm/types";
import { createKieAudioPort } from "./createKieAudioPort";
import { createKieImagePort } from "./createKieImagePort";
import { createKieVideoPort } from "./createKieVideoPort";

const UNSUPPORTED =
  "Kie.ai is available for image, video and reviewed audio operations in Muse";

function unsupportedError(): Error {
  return Object.assign(new Error(UNSUPPORTED), { statusCode: 400 });
}

export const kieProvider: LlmProvider = {
  id: "kie",
  async fetchCatalog(modality) {
    return { [modality]: [] };
  },
  generateText() {
    return Promise.reject(unsupportedError());
  },
  streamText() {
    return Promise.reject(unsupportedError());
  },
  video: createKieVideoPort({
    fetchFn: fetch,
    apiKey: () => process.env.KIE_API_KEY,
  }),
  imageJobs: createKieImagePort({
    fetchFn: fetch,
    apiKey: () => process.env.KIE_API_KEY,
  }),
  audioJobs: createKieAudioPort({
    fetchFn: fetch,
    apiKey: () => process.env.KIE_API_KEY,
  }),
  modelJobs: noModelJobs,
};
