import { DEFAULT_IMAGE_SETTING_KEYS } from "./constants";
import type { ModelPath, ModelSummary } from "./types";
import { isRecord } from "./utils/isRecord";
import { numberFrom } from "./utils/numberFrom";
import { outputModalityFrom } from "./utils/outputModalityFrom";
import { stringArray } from "./utils/stringArray";

export function normalizeModel(raw: unknown): ModelSummary | undefined {
  if (!isRecord(raw) || typeof raw.id !== "string" || raw.id === "") {
    return undefined;
  }
  if (!isRecord(raw.architecture)) {
    return undefined;
  }

  const pricing = isRecord(raw.pricing) ? raw.pricing : {};
  const [provider] = raw.id.split("/");
  const inputModalities = stringArray(raw.architecture.input_modalities);
  const outputModality = outputModalityFrom(
    stringArray(raw.architecture.output_modalities)
  );
  const path: ModelPath =
    outputModality === "image"
      ? "image"
      : outputModality === "video"
        ? "video"
        : "chat";
  return {
    id: raw.id,
    name: typeof raw.name === "string" ? raw.name : raw.id,
    provider: provider ?? raw.id,
    host: "openrouter",
    outputModality,
    inputModalities,
    contextLength: numberFrom(raw.context_length),
    promptPrice: numberFrom(pricing.prompt),
    completionPrice: numberFrom(pricing.completion),
    // OpenRouter publishes only a per-token image rate, which is not what
    // `imagePrice` means. Rather than emit a value ~4000x off, this adapter
    // reports 0 and image rows render "—".
    imagePrice: 0,
    createdAt: numberFrom(raw.created),
    supportsReasoning: isRecord(raw.reasoning),
    capabilities: {
      path,
      acceptsImageInput: inputModalities.includes("image"),
      supportsMask: false,
      settings: DEFAULT_IMAGE_SETTING_KEYS,
      imageInputSource: "catalog",
      // OpenRouter settings are hardcoded into the request today; nothing
      // published says which a model honours.
      settingsSource: "default",
    },
  };
}
