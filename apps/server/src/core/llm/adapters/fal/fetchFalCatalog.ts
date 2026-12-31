import { FAL_MODELS } from "@splayflo/models";
import type { CatalogFetchResult } from "@/core/llm/types";
import { fetchFalPrices } from "./fetchFalPrices";
import { toFalModelSummary } from "./toFalModelSummary";
import type { FalClientDeps } from "./types";

export async function fetchFalCatalog(
  deps: FalClientDeps
): Promise<CatalogFetchResult> {
  const prices = await fetchFalPrices(
    deps,
    FAL_MODELS.map((entry) => entry.text.id)
  );
  const rows = FAL_MODELS.map((entry) => {
    const price = prices.get(entry.text.id);
    return toFalModelSummary(
      entry,
      price !== undefined && price.unit === "images" ? price.unitPrice : 0
    );
  });
  return {
    image: rows.filter((row) => row.outputModality === "image"),
    video: rows.filter((row) => row.outputModality === "video"),
    // fal's picker table lists no 3D model: the approved ones come from the grant.
    model: rows.filter((row) => row.outputModality === "model"),
  };
}
