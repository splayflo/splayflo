import type { PersistedJobBatch } from "./types";

/**
 * Whether `batch` is this device's to drive (sync spec §10): its `deviceId`
 * is `deviceId` (this device's, `storage.deviceId()`), or it names none, a
 * batch from before 3.4 that belongs to the device holding it. `deviceId`
 * is `null` in the local kind, where no other device exists: every batch
 * there is this device's, whatever it names, so a changed device id (its
 * write lost or refused) never strands one.
 */
export function isOwnBatch<TInput>(
  batch: PersistedJobBatch<TInput>,
  deviceId: string | null
): boolean {
  return (
    deviceId === null ||
    batch.deviceId === undefined ||
    batch.deviceId === deviceId
  );
}
