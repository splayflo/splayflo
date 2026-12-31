import type { CostStep, HostCost } from "@/core/llm/types";
import { isRecord } from "@/types/typeguards";

function usdOf(value: unknown): number | undefined {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : undefined;
  }
  if (typeof value !== "string" || value.trim() === "") {
    return undefined;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

/**
 * The AI Gateway reports a call's bill as `providerMetadata.gateway.cost`, a
 * USD string, and names the call `generationId`.
 */
export function readGatewayCost(step: CostStep): HostCost {
  const metadata = step.providerMetadata;
  const gateway = isRecord(metadata) ? metadata.gateway : undefined;
  if (!isRecord(gateway)) {
    return {};
  }
  const costUsd = usdOf(gateway.cost);
  return {
    ...(costUsd === undefined ? {} : { costUsd }),
    ...(typeof gateway.generationId === "string"
      ? { hostRequestId: gateway.generationId }
      : {}),
  };
}
