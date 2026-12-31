import { LLM_SAMPLING_PRESETS } from "./llmSamplingPresets";
import type { LlmTextSettings } from "./types";

export function applyLlmSamplingPreset(
  selection: string
): LlmTextSettings | undefined {
  switch (selection) {
    case "default":
      return {};
    case "precise":
    case "balanced":
    case "creative": {
      const preset = LLM_SAMPLING_PRESETS[selection];
      return {
        temperature: preset.temperature,
        topP: preset.topP,
        frequencyPenalty: 0,
        presencePenalty: 0,
      };
    }
    default:
      return;
  }
}
