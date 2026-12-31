import type { LlmModality } from "../types";

const MODALITIES: readonly LlmModality[] = ["image", "video", "audio", "text"];

export function outputModalityFrom(values: readonly string[]): LlmModality {
  return MODALITIES.find((modality) => values.includes(modality)) ?? "text";
}
