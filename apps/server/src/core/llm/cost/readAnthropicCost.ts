import type { CostStep, HostCost } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards";

/**
 * The Claude API returns no bill with a call, only token counts, so the cost
 * stays unknown. `@ai-sdk/anthropic` puts the message id (`msg_…`) in the
 * step's `response.id`; that is the host's own id for the call.
 */
export function readAnthropicCost(step: CostStep): HostCost {
  const id = isRecord(step.response) ? step.response.id : undefined;
  return typeof id === "string" && id !== "" ? { hostRequestId: id } : {};
}
