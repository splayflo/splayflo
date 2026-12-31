/**
 * The model catalog request (`/api/llm/models`) gives up when no reply
 * arrives within this long. useModelCatalog retries once, then falls back to
 * the bundled models.
 */
export const CATALOG_REQUEST_MS = 15_000;
