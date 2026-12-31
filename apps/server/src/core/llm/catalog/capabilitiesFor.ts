import type {
  LlmModality,
  ModelCapabilities,
  ModelSummary,
} from "@splayflo/models";
import { parseModelRef } from "@splayflo/models";
import {
  defaultHostId,
  getActiveProvider,
  type ProviderId,
} from "@/core/llm/provider";
import { providerIdForHost } from "@/core/llm/providerIdForHost";
import { getModelCatalog } from "./modelCatalogCache";

export type CapabilitiesLookup =
  | { ok: true; capabilities: ModelCapabilities }
  | {
      ok: false;
      code: "catalog_unavailable" | "invalid_request";
      error: string;
    };

type LoadCatalog = (
  providerId: ProviderId,
  modality: LlmModality
) => Promise<{ models: readonly ModelSummary[] }>;

/** Audio models are dropped during normalization, so no id can live there. */
const SEARCHED: readonly LlmModality[] = ["image", "text", "video"];

/**
 * Reads the existing per-modality cache, so this adds no network dependency and
 * no second source of truth. The two failures below must not be merged: one is
 * the environment, the other is the request.
 */
export async function capabilitiesFor(
  ref: string,
  loadCatalog: LoadCatalog = getModelCatalog
): Promise<CapabilitiesLookup> {
  const parsed = parseModelRef(ref);
  const modelId = parsed?.modelId ?? ref;
  const providerId: ProviderId =
    getActiveProvider().id === "mock"
      ? "mock"
      : providerIdForHost(parsed?.host ?? defaultHostId());
  let anyModalityLoaded = false;

  for (const modality of SEARCHED) {
    try {
      const catalog = await loadCatalog(providerId, modality);
      anyModalityLoaded = true;
      const found = catalog.models.find((model) => model.id === modelId);
      if (found !== undefined) {
        return { ok: true, capabilities: found.capabilities };
      }
    } catch {
      // Try the remaining modalities before calling the catalog dead.
    }
  }

  return anyModalityLoaded
    ? {
        ok: false,
        code: "invalid_request",
        error: `Model "${ref}" is not in the loaded catalog`,
      }
    : {
        ok: false,
        code: "catalog_unavailable",
        error: "The model catalog could not be loaded",
      };
}
