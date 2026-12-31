import { deriveModelCapabilities } from "./deriveModelCapabilities";
import type { LlmModality, ModelPath, ModelSummary } from "./types";
import { isRecord } from "./utils/isRecord";
import { numberFrom } from "./utils/numberFrom";
import { outputModalityFrom } from "./utils/outputModalityFrom";
import { stringArray } from "./utils/stringArray";

/** Only used when an entry publishes no `modalities` at all. */
const PATH_FALLBACK_MODALITY: Readonly<Record<ModelPath, LlmModality>> = {
  chat: "text",
  image: "image",
  video: "video",
  model: "model",
  audio: "audio",
};

export function normalizeGatewayModel(raw: unknown): ModelSummary | undefined {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") {
    return undefined;
  }
  // Capability derivation is also the gate: a type with no provider API — an
  // embedding, a reranker, a speech model — yields undefined and is dropped.
  const capabilities = deriveModelCapabilities(raw);
  if (capabilities === undefined) {
    return undefined;
  }

  const pricing = isRecord(raw.pricing) ? raw.pricing : {};
  const imagePricing =
    typeof pricing.image === "number" || typeof pricing.image === "string"
      ? pricing.image
      : pricing.image_dimension_quality_pricing;
  const modalities = isRecord(raw.modalities) ? raw.modalities : {};
  const outputs = stringArray(modalities.output);
  const outputModality =
    outputs.length > 0
      ? outputModalityFrom(outputs)
      : PATH_FALLBACK_MODALITY[capabilities.path];
  const tags = stringArray(raw.tags);
  const inputModalities = ["text"];
  if (tags.includes("vision")) {
    inputModalities.push("image");
  }
  if (tags.includes("file-input")) {
    inputModalities.push("file");
  }

  return {
    id: raw.id,
    name: typeof raw.name === "string" ? raw.name : raw.id,
    provider: typeof raw.owned_by === "string" ? raw.owned_by : raw.id,
    host: "vercel",
    outputModality,
    inputModalities,
    contextLength: numberFrom(raw.context_window),
    promptPrice: numberFrom(pricing.input),
    completionPrice: numberFrom(pricing.output),
    imagePrice:
      typeof imagePricing === "number" || typeof imagePricing === "string"
        ? numberFrom(imagePricing)
        : 0,
    // `created` is when Gateway added the model; `released` is when it shipped.
    createdAt: numberFrom(raw.released) || numberFrom(raw.created),
    supportsReasoning: tags.includes("reasoning"),
    capabilities,
  };
}
