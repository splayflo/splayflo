import type { SyncDeviceLabel } from "@splayflo/sync";
import { classifySyncDevice } from "./classifySyncDevice";

/**
 * This browser's device label (versions spec §8), read from the navigator at
 * each call: Chrome's device emulation changes the platform, the user agent
 * and the pointer without a reload.
 */
export function readSyncDeviceLabel(): SyncDeviceLabel {
  return classifySyncDevice({
    platform: navigator.platform,
    userAgent: navigator.userAgent,
    coarsePointer: matchMedia("(pointer: coarse)").matches,
  });
}
