import type { HostCost } from "@/core/llm/types";

/**
 * One call's cost over its steps (a stream may take up to 200). Every step
 * bills, so one step without a cost leaves the whole call unknown. The id is
 * the first step's that is present.
 */
export function sumStepCosts(steps: readonly HostCost[]): HostCost {
  const hostRequestId = steps.find(
    (step) => step.hostRequestId !== undefined
  )?.hostRequestId;
  const known =
    steps.length > 0 && steps.every((step) => step.costUsd !== undefined);
  const costUsd = known
    ? steps.reduce((sum, step) => sum + (step.costUsd ?? 0), 0)
    : undefined;
  return {
    ...(costUsd === undefined ? {} : { costUsd }),
    ...(hostRequestId === undefined ? {} : { hostRequestId }),
  };
}
