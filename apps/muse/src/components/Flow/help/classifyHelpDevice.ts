import type { HelpDevice } from "./types";

const APPLE = /mac|iphone|ipad|ipod/i;

/**
 * A Mac, an iPad and an iPhone have the Mac keys (an iPad's keyboard has ⌘
 * and ⌥); everything else has the PC ones. A main pointer that is a finger
 * makes it a touch device. iPadOS Safari presents itself as a Mac, so the
 * pointer, not the user agent, tells an iPad from a Mac.
 */
export function classifyHelpDevice({
  platform,
  userAgent,
  coarsePointer,
}: {
  platform: string;
  userAgent: string;
  coarsePointer: boolean;
}): HelpDevice {
  const apple = APPLE.test(platform === "" ? userAgent : platform);
  return { keys: apple ? "mac" : "pc", touch: coarsePointer };
}
