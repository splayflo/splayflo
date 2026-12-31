import type { ModelCatalogState, UseModelCatalogResult } from "@splayflo/flow";
import { MODEL_HOST_IDS, PROVIDER_DIRECTORY } from "@splayflo/models";

/** Configuration comes from the server. A bundled model or mock host proves nothing. */
export function providerDirectoryRows(
  catalog: ModelCatalogState,
  mode: UseModelCatalogResult["providerMode"]
) {
  return PROVIDER_DIRECTORY.map((provider) => {
    if (provider.kind === "catalog-only") {
      return { ...provider, configured: false, status: "No direct models yet" };
    }
    if (provider.id === MODEL_HOST_IDS.anthropic) {
      return { ...provider, configured: false, status: "Server only" };
    }
    // Failed discovery omits the host even when its key is configured.
    const listed = catalog.hosts.includes(provider.id);
    if (
      catalog.isLoading ||
      !mode ||
      mode === "unknown" ||
      (mode === "configured" && catalog.isStale && !listed)
    ) {
      return { ...provider, configured: false, status: "Not checked" };
    }
    const configured = mode === "configured" && listed;
    return {
      ...provider,
      configured,
      status: configured ? "Configured" : "Not connected",
    };
  });
}
