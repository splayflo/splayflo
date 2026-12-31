import { isRecord } from "@/types/typeguards";
import { FAL_PRICING_URL } from "./constants";
import { falHeaders } from "./falHeaders";
import type { FalClientDeps } from "./types";

export async function fetchFalPrices(
  deps: FalClientDeps,
  endpointIds: readonly string[]
): Promise<ReadonlyMap<string, { unitPrice: number; unit: string }>> {
  const prices = new Map<string, { unitPrice: number; unit: string }>();
  const query = endpointIds
    .map((id) => `endpoint_id=${encodeURIComponent(id)}`)
    .join("&");
  try {
    const response = await deps.fetchFn(`${FAL_PRICING_URL}?${query}`, {
      headers: falHeaders(deps.apiKey()),
    });
    if (!response.ok) {
      return prices;
    }
    const payload: unknown = await response.json();
    if (!(isRecord(payload) && Array.isArray(payload.prices))) {
      return prices;
    }
    for (const row of payload.prices) {
      if (
        isRecord(row) &&
        typeof row.endpoint_id === "string" &&
        typeof row.unit_price === "number" &&
        typeof row.unit === "string"
      ) {
        prices.set(row.endpoint_id, {
          unitPrice: row.unit_price,
          unit: row.unit,
        });
      }
    }
  } catch {
    return prices;
  }
  return prices;
}
