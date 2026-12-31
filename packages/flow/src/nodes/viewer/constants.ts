/** Marks a resolved payload as a `ViewerPayloadLease`, so no plain payload object is ever read as one. */
export const VIEWER_PAYLOAD_LEASE = Symbol("viewer-payload-lease");
