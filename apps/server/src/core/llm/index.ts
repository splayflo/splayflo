import { anthropicProvider } from "./adapters/anthropic";
import { falProvider } from "./adapters/fal";
import { gatewayProvider } from "./adapters/gateway";
import { kieProvider } from "./adapters/kie";
import { mockProvider } from "./adapters/mock";
import { openRouterProvider } from "./adapters/openrouter";
import { validateMuseInitialModels } from "./contracts/museInitialModel";
import {
  registerProvider,
  resolveProviderId,
  setActiveProviderId,
} from "./provider";

// All providers register at boot: a persisted row may name any of them, and a
// `mock: true` body must be answerable whatever LLM_PROVIDER says.
registerProvider(gatewayProvider);
registerProvider(openRouterProvider);
registerProvider(falProvider);
registerProvider(kieProvider);
registerProvider(anthropicProvider);
registerProvider(mockProvider);
setActiveProviderId(resolveProviderId(process.env.LLM_PROVIDER));
validateMuseInitialModels();

export { createLlmGenerateRoute } from "./routes/generate";
export { createLlmModelsRoute, llmModelsRoute } from "./routes/models";
export { createLlmNameRoute } from "./routes/nameNode";
export { createLlmStreamRoute } from "./routes/stream";
