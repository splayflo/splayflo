import { DEVICE_ID_KEY } from "@/storage/constants";

/**
 * This browser's device id (sync spec §6), read from `localStorage` at every
 * call: the one stored under `flow:device-id:v1`, so an id another tab
 * stored over this one's is the one answered. With nothing stored, it
 * answers `unstored` when the caller holds one (an id minted earlier whose
 * write storage refused), or mints a UUID, stores it and answers what is
 * stored after the write, so two tabs that both found nothing and both
 * minted answer the one id the last write left. `stored` is false when the
 * answer is not in storage: the caller keeps that id as its `unstored` for
 * the page, and the next page mints again.
 */
export function readDeviceId(
  storage: Storage,
  unstored: string | null
): { id: string; stored: boolean } {
  const current = storage.getItem(DEVICE_ID_KEY);
  if (current !== null && current !== "") {
    return { id: current, stored: true };
  }
  if (unstored !== null) {
    return { id: unstored, stored: false };
  }
  const minted = crypto.randomUUID();
  try {
    storage.setItem(DEVICE_ID_KEY, minted);
  } catch (error) {
    console.warn("flow: the device id could not be stored", error);
    return { id: minted, stored: false };
  }
  return { id: storage.getItem(DEVICE_ID_KEY) ?? minted, stored: true };
}
