export const LLM_SAMPLING_PRESET_NAMES = [
  "precise",
  "balanced",
  "creative",
] as const;

export type LlmSamplingPresetName = (typeof LLM_SAMPLING_PRESET_NAMES)[number];

export const LLM_SAMPLING_PRESETS: Record<
  LlmSamplingPresetName,
  { temperature: number; topP: number }
> = {
  precise: { temperature: 0.2, topP: 1 },
  balanced: { temperature: 0.7, topP: 1 },
  creative: { temperature: 1, topP: 0.95 },
};
