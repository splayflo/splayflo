import { getSourceLabel } from "@/nodes/getSourceLabel/getSourceLabel";
import type { FlowTextEditorVersionOrigin } from "@/textEditorHistory/types";

/**
 * The persisted `sourceLabel` was correct when the import happened, and stops
 * being correct the moment the source node is renamed. Prefer the live name;
 * keep the stored one for a source that no longer exists.
 */
export function versionOriginLabel(
  origin: FlowTextEditorVersionOrigin,
  nodes: readonly {
    id: string;
    type?: string;
    data: Record<string, unknown>;
  }[]
): string | undefined {
  if (origin.type === "file") {
    return origin.fileName;
  }
  if (origin.type !== "import") {
    return undefined;
  }
  const source = nodes.find((node) => node.id === origin.sourceNodeId);
  return source ? getSourceLabel(source) : origin.sourceLabel;
}
