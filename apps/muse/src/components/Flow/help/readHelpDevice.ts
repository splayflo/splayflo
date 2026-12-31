import { classifyHelpDevice } from "./classifyHelpDevice";
import type { HelpDevice } from "./types";

/** The device in hand, read when the help panel opens: Chrome's device
    emulation can change it without a reload. */
export function readHelpDevice(): HelpDevice {
  return classifyHelpDevice({
    platform: navigator.platform,
    userAgent: navigator.userAgent,
    coarsePointer: window.matchMedia("(pointer: coarse)").matches,
  });
}
