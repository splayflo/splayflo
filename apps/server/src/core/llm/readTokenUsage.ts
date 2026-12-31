import type { TokenUsage } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards";

function numberOf(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

/** The AI SDK's `LanguageModelUsage` as the port's `TokenUsage`; undefined when it is not one. */
export function readTokenUsage(value: unknown): TokenUsage | undefined {
  if (!isRecord(value)) {
    return;
  }
  const details = isRecord(value.inputTokenDetails)
    ? value.inputTokenDetails
    : {};
  const input = numberOf(value.inputTokens);
  const output = numberOf(value.outputTokens);
  const total = numberOf(value.totalTokens);
  const cacheRead = numberOf(details.cacheReadTokens);
  const cacheWrite = numberOf(details.cacheWriteTokens);
  return {
    ...(input === undefined ? {} : { inputTokens: input }),
    ...(output === undefined ? {} : { outputTokens: output }),
    ...(total === undefined ? {} : { totalTokens: total }),
    ...(cacheRead === undefined ? {} : { cacheReadTokens: cacheRead }),
    ...(cacheWrite === undefined ? {} : { cacheWriteTokens: cacheWrite }),
  };
}
