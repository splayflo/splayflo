import type { LlmModality } from "@splayflo/models";
import type { ModelCatalogState } from "@/stores/modelCatalog";

/** Check the operation in use, even if a sibling on the same row can run. */
export function modelAccessIssue(
  catalog: ModelCatalogState,
  output: LlmModality,
  modelRef: string,
  operationId?: string
): string | undefined {
  const { access } = catalog;
  if (access && !access.live.includes(output)) {
    return catalog.isLoading
      ? "Checking model access…"
      : "Model access could not be verified. Refresh the model list.";
  }
  if (access?.liveUnavailable) {
    return access.owner
      ? "No AI provider is connected. For live results, set up a provider on the server."
      : "No AI provider is connected. For live results, ask the owner to connect one.";
  }
  const model = catalog.models.find((row) => row.id === modelRef);
  const summaries = model?.operationSummaries?.filter(
    (row) => operationId === undefined || row.operationId === operationId
  );
  if (!summaries?.length) {
    // Flow also supports legacy adapters without operation discovery.
    return access
      ? "This model or operation is no longer listed. Refresh the model list or choose a compatible model."
      : undefined;
  }
  if (summaries.some((row) => row.availability.state === "available")) {
    return;
  }
  const state = summaries[0]?.availability;
  if (state?.state !== "unavailable") {
    return;
  }
  switch (state.reason) {
    case "host-unconfigured":
      return access?.owner
        ? `Provider not configured. Set up ${model?.host} on the server and refresh the model list.`
        : "Provider not configured. Ask the owner to set it up.";
    case "person-denied":
      return access?.owner
        ? "This account lacks permission. Check the server’s spending grant."
        : "This account lacks permission. Ask the owner for access.";
    case "route-unavailable":
      return "This route is unavailable right now. Refresh the model list or try again later.";
    default:
      return;
  }
}
