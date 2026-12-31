import type { HostCost } from "@/core/llm/types";

/** Spread into a port result: a `cost` key only when the host said something. */
export function withCost(cost: HostCost): { cost?: HostCost } {
  return cost.costUsd === undefined && cost.hostRequestId === undefined
    ? {}
    : { cost };
}
