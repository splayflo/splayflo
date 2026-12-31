import { VIEWER_PAYLOAD_LEASE } from "./constants";

/**
 * A payload that holds something (an object URL) until the viewer lets go of
 * it: once a later payload is on show, when the viewer unmounts, or at once
 * when the resolution it answered was replaced before it settled.
 */
export type ViewerPayloadLease = {
  [VIEWER_PAYLOAD_LEASE]: true;
  value: unknown;
  release: () => void;
  /** Optional identity of the materialized image, separate from the renderer payload. */
  assetId?: string;
};

/** Wraps a resolved payload with the call that lets go of what it holds. */
export function viewerPayloadLease(
  value: unknown,
  release: () => void,
  assetId?: string
): ViewerPayloadLease {
  return {
    [VIEWER_PAYLOAD_LEASE]: true,
    value,
    release,
    ...(assetId ? { assetId } : {}),
  };
}
