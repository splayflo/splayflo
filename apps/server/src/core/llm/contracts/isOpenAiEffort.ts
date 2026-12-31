import type { OpenAiEffort } from "@/core/llm/types";

const EFFORTS: readonly unknown[] = [
  "none",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
];

export function isOpenAiEffort(value: unknown): value is OpenAiEffort {
  return EFFORTS.includes(value);
}
