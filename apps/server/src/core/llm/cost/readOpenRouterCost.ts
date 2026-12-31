import type { CostStep, HostCost } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards";

/**
 * `@openrouter/ai-sdk-provider` puts OpenRouter's `usage.cost` (USD) under
 * `providerMetadata.openrouter.usage` and its generation id in the step's
 * `response.id`.
 */
export function readOpenRouterCost(step: CostStep): HostCost {
  const metadata = step.providerMetadata;
  const openrouter = isRecord(metadata) ? metadata.openrouter : undefined;
  const usage = isRecord(openrouter) ? openrouter.usage : undefined;
  const cost = isRecord(usage) ? usage.cost : undefined;
  const id = isRecord(step.response) ? step.response.id : undefined;
  return {
    ...(typeof cost === "number" && Number.isFinite(cost)
      ? { costUsd: cost }
      : {}),
    ...(typeof id === "string" && id !== "" ? { hostRequestId: id } : {}),
  };
}
