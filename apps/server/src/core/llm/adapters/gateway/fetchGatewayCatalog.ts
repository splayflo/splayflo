import {
  type LlmModality,
  type ModelSummary,
  normalizeGatewayModel,
} from "@splayflo/models";
import type { CatalogFetch, CatalogFetchResult } from "@/core/llm/types";

const GATEWAY_MODELS_URL = "https://ai-gateway.vercel.sh/v1/models";

export async function fetchGatewayCatalog(
  modality: LlmModality,
  fetchFn: CatalogFetch = fetch
): Promise<CatalogFetchResult> {
  const response = await fetchFn(GATEWAY_MODELS_URL, {
    headers: { accept: "application/json" },
  });

  if (!response.ok) {
    throw new Error(
      `Gateway models request failed: ${response.status} ${response.statusText}`
    );
  }

  const payload: unknown = await response.json();
  const entries = Array.isArray(payload)
    ? payload
    : typeof payload === "object" &&
        payload !== null &&
        "data" in payload &&
        Array.isArray(payload.data)
      ? payload.data
      : undefined;

  if (entries === undefined) {
    throw new Error("Gateway models response missing data array");
  }

  const buckets: Record<LlmModality, ModelSummary[]> = {
    text: [],
    image: [],
    video: [],
    audio: [],
    model: [],
  };

  for (const entry of entries) {
    const model = normalizeGatewayModel(entry);
    if (model !== undefined) {
      buckets[model.outputModality].push(model);
    }
  }

  return { ...buckets, [modality]: buckets[modality] };
}
