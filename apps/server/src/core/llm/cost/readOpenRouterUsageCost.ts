import type { HostCost } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards";

/**
 * A JSON body OpenRouter answered with: `/api/v1/images` carries `usage.cost`
 * "when available", and the poll that reports a video done carries it too.
 */
export function readOpenRouterUsageCost(body: unknown): HostCost {
  if (!isRecord(body)) {
    return {};
  }
  const cost = isRecord(body.usage) ? body.usage.cost : undefined;
  return {
    ...(typeof cost === "number" && Number.isFinite(cost)
      ? { costUsd: cost }
      : {}),
    ...(typeof body.id === "string" && body.id !== ""
      ? { hostRequestId: body.id }
      : {}),
  };
}
