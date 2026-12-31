/**
 * A claim on new content (sync spec §9, "Claims: one device names, one device
 * imports"; row 9): a node's synced `nameClaim` or `importClaim`, written
 * through the store before a device acts and read back from the document
 * (`useCanvasDoc().dataValue`) after `SYNC_CLAIM_SETTLE_MS`. `key` is the
 * content's `fingerprintText`; `deviceId` is the claiming device's
 * `storage.deviceId()`. New claims also carry a unique `attemptId` so two
 * tabs of the same device can distinguish their writes after merge.
 * Read one with `isSyncClaim`.
 */
export type SyncClaim = { key: string; deviceId: string; attemptId?: string };
