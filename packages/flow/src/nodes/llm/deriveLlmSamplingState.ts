import {
  LLM_SAMPLING_PRESET_NAMES,
  LLM_SAMPLING_PRESETS,
  type LlmSamplingPresetName,
} from "./llmSamplingPresets";
import type { LlmTextSettings } from "./types";

export type LlmSamplingState = "default" | LlmSamplingPresetName | "custom";

const EPSILON = 1e-9;

function matches(value: number | undefined, target: number): boolean {
  return value !== undefined && Math.abs(value - target) < EPSILON;
}

export function deriveLlmSamplingState(
  settings: LlmTextSettings | undefined
): LlmSamplingState {
  if (settings === undefined) {
    return "default";
  }
  const { temperature, topP, frequencyPenalty, presencePenalty } = settings;
  if (
    temperature === undefined &&
    topP === undefined &&
    frequencyPenalty === undefined &&
    presencePenalty === undefined
  ) {
    return "default";
  }
  for (const name of LLM_SAMPLING_PRESET_NAMES) {
    const preset = LLM_SAMPLING_PRESETS[name];
    if (
      matches(temperature, preset.temperature) &&
      matches(topP, preset.topP) &&
      matches(frequencyPenalty, 0) &&
      matches(presencePenalty, 0)
    ) {
      return name;
    }
  }
  return "custom";
}
