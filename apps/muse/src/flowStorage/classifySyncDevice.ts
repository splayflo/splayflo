import type { SyncDeviceLabel } from "@splayflo/sync";

/**
 * The label a sync device is saved under in versions (versions spec §8, "The
 * device label"), decided in this order: a user agent naming the iPhone; one
 * naming the iPad, or a Mac platform with a coarse pointer (iPadOS Safari's
 * desktop-class mode reads as a Mac with a touch screen); one naming Android
 * (its platform reads as Linux); then by platform. A browser that tells
 * nothing is "Another device".
 */
export function classifySyncDevice({
  platform,
  userAgent,
  coarsePointer,
}: {
  platform: string;
  userAgent: string;
  coarsePointer: boolean;
}): SyncDeviceLabel {
  const isMac = /^mac/i.test(platform);
  if (/iPhone/.test(userAgent)) {
    return "iPhone";
  }
  if (/iPad/.test(userAgent) || (isMac && coarsePointer)) {
    return "iPad";
  }
  if (/Android/i.test(userAgent)) {
    return "Android device";
  }
  if (isMac) {
    return "Mac";
  }
  if (/^win/i.test(platform)) {
    return "Windows PC";
  }
  if (/linux/i.test(platform)) {
    return "Linux PC";
  }
  return "Another device";
}
