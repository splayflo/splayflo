import type { AnthropicEffort } from "@/core/llm/types";

const EFFORTS: readonly unknown[] = ["low", "medium", "high", "xhigh", "max"];

export function isAnthropicEffort(value: unknown): value is AnthropicEffort {
  return EFFORTS.includes(value);
}
