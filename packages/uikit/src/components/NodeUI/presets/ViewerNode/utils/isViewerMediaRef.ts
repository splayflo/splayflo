import type { ViewerMediaRef } from "../ViewerNode.types";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Narrows an untrusted viewer payload to a media ref. Never throws. */
export function isViewerMediaRef(value: unknown): value is ViewerMediaRef {
  if (!isRecord(value) || typeof value.src !== "string") {
    return false;
  }

  return (
    value.kind === "image" || value.kind === "audio" || value.kind === "video"
  );
}
