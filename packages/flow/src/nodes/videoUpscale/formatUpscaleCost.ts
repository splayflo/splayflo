import type { UpscaleCostEstimate } from "./types";

/** The card's cost line. */
export function formatUpscaleCost(estimate: UpscaleCostEstimate): string {
  if (estimate.kind === "unpublished") {
    return estimate.reason;
  }
  return estimate.usd < 0.005
    ? "Under $0.01"
    : `About $${estimate.usd.toFixed(2)}`;
}
