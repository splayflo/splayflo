import { SYNC_DEVICE_LABELS, SYNC_OTHER_DEVICE } from "./constants";
import type { SyncDeviceLabel } from "./types";

/** The label a request's device header names when the list holds it, else "Another device": the server never stores free text from a header. */
export function normalizeDeviceLabel(value: string | null): SyncDeviceLabel {
  const found = SYNC_DEVICE_LABELS.find((label) => label === value);
  return found ?? SYNC_OTHER_DEVICE;
}
