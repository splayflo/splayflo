import { VIEWER_PAYLOAD_LEASE } from "./constants";
import type { ViewerPayloadLease } from "./viewerPayloadLease";

export function isViewerPayloadLease(
  value: unknown
): value is ViewerPayloadLease {
  return (
    typeof value === "object" &&
    value !== null &&
    VIEWER_PAYLOAD_LEASE in value &&
    "release" in value &&
    typeof value.release === "function"
  );
}
