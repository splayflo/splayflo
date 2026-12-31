import type { FlowTextEditorVersionOrigin } from "./types";

export function isFlowTextEditorVersionOrigin(
  value: unknown
): value is FlowTextEditorVersionOrigin {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return false;
  }
  if (value.type === "manual") {
    return true;
  }
  if (value.type === "file") {
    return (
      "fileName" in value &&
      typeof value.fileName === "string" &&
      value.fileName.length > 0
    );
  }
  if (value.type !== "import") {
    return false;
  }

  return (
    "sourceNodeId" in value &&
    typeof value.sourceNodeId === "string" &&
    value.sourceNodeId.length > 0 &&
    "sourceHandle" in value &&
    typeof value.sourceHandle === "string" &&
    value.sourceHandle.length > 0 &&
    "sourceRevisionKey" in value &&
    typeof value.sourceRevisionKey === "string" &&
    value.sourceRevisionKey.length > 0 &&
    "sourceLabel" in value &&
    typeof value.sourceLabel === "string" &&
    value.sourceLabel.length > 0
  );
}
