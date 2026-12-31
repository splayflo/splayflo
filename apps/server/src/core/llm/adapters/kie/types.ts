import type { CatalogFetch } from "@/core/llm/types";

export type KieClientDeps = {
  fetchFn: CatalogFetch;
  apiKey: () => string | undefined;
};
