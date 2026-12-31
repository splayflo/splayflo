import type { LlmModality } from "@splayflo/models";

export function kindModalityMismatch(input: {
  emitted: LlmModality | undefined;
  expected: LlmModality;
}): string | null {
  if (input.emitted === undefined || input.emitted === input.expected) {
    return null;
  }
  if (input.emitted === "audio") {
    return "This model outputs audio, which this node does not support.";
  }
  return `This model outputs ${input.emitted}, not ${input.expected}. Pick a ${input.expected} model.`;
}
