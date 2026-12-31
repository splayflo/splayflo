import { isFlowTextEditorVersionOrigin } from "./isFlowTextEditorVersionOrigin";
import type { FlowTextEditorVersion } from "./types";

export function isFlowTextEditorVersion(
  value: unknown
): value is FlowTextEditorVersion {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  return (
    "id" in value &&
    typeof value.id === "string" &&
    value.id.length > 0 &&
    "number" in value &&
    typeof value.number === "number" &&
    Number.isInteger(value.number) &&
    value.number > 0 &&
    "markdown" in value &&
    typeof value.markdown === "string" &&
    value.markdown.trim().length > 0 &&
    "createdAt" in value &&
    typeof value.createdAt === "number" &&
    Number.isFinite(value.createdAt) &&
    value.createdAt >= 0 &&
    "parentVersionId" in value &&
    (value.parentVersionId === null ||
      (typeof value.parentVersionId === "string" &&
        value.parentVersionId.length > 0)) &&
    "origin" in value &&
    isFlowTextEditorVersionOrigin(value.origin)
  );
}
