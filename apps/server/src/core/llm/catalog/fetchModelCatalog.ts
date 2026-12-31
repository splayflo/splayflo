import {
  type LlmModality,
  type ModelSummary,
  normalizeModels,
} from "@splayflo/models";
import type { CatalogFetch } from "@/core/llm/types";

const MODELS_URL = "https://openrouter.ai/api/v1/models";

export type ModelCatalogFetch = CatalogFetch;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/**
 * GET /api/v1/models is public. The request is intentionally keyless so the
 * picker works when OPENROUTER_API_KEY is not configured.
 */
export async function fetchModelCatalog(
  outputModality: LlmModality,
  fetchFn: ModelCatalogFetch = fetch
): Promise<ModelSummary[]> {
  const response = await fetchFn(
    `${MODELS_URL}?output_modality=${outputModality}`,
    { headers: { accept: "application/json" } }
  );

  if (!response.ok) {
    throw new Error(
      `OpenRouter models request failed: ${response.status} ${response.statusText}`
    );
  }

  const payload: unknown = await response.json();
  if (!(isRecord(payload) && Array.isArray(payload.data))) {
    throw new Error("OpenRouter models response missing data array");
  }

  return normalizeModels(payload.data);
}
