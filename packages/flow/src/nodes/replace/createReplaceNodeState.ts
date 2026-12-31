import { findMuseAction } from "@/nodes/llm/findMuseAction";
import { museActionIssue } from "@/nodes/llm/museActionIssue";
import { $modelCatalog } from "@/stores/modelCatalog";
import { REPLACE_KIND } from "./constants";
import type { ReplaceNodeState } from "./types";

export function createReplaceNodeState(): ReplaceNodeState {
  const catalog = $modelCatalog.get();
  const choice = museActionIssue(catalog, "replace")
    ? null
    : findMuseAction(catalog.models, "replace");
  return {
    kind: REPLACE_KIND,
    name: "",
    nameCleared: false,
    setup: { source: null, regions: [], pairs: [] },
    modelRef: choice?.available ? choice.operation.modelRef : "",
    media: null,
  };
}
