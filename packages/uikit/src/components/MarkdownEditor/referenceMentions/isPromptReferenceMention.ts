import type { PromptReferenceMention } from "./types";

export function isPromptReferenceMention(
  value: unknown
): value is PromptReferenceMention {
  return (
    typeof value === "object" &&
    value !== null &&
    "edgeId" in value &&
    typeof value.edgeId === "string" &&
    value.edgeId.length > 0 &&
    "sourceId" in value &&
    typeof value.sourceId === "string" &&
    value.sourceId.length > 0 &&
    "sourceHandle" in value &&
    (value.sourceHandle === null || typeof value.sourceHandle === "string") &&
    "kind" in value &&
    (value.kind === "video" || value.kind === "image") &&
    "name" in value &&
    typeof value.name === "string"
  );
}
