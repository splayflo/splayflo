import type { Model3dCostEstimate } from "./types";

export function formatModel3dCost(estimate: Model3dCostEstimate): string {
  const price = `$${estimate.usd.toFixed(2)}`;
  return estimate.note === undefined ? price : `${price} ${estimate.note}`;
}
