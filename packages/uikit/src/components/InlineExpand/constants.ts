import type { Transition } from "motion/react";
import { MOTION_EASE, MOTION_MS } from "@/motion";

export const POP_WIDTH_PX = 360;
export const POP_HEIGHT_PX = 230;
/** The shell's border class reserves one pixel on every edge. */
export const POP_BORDER_PX = 1;

/** How far a popped field stays inside the window's edges. */
export const POP_VIEWPORT_MARGIN_PX = 16;

export const POP_OPEN_TRANSITION = {
  duration: MOTION_MS.popIn / 1000,
  ease: MOTION_EASE.enter,
} satisfies Transition;

export const POP_CLOSE_TRANSITION = {
  duration: MOTION_MS.popOut / 1000,
  ease: MOTION_EASE.enter,
  opacity: {
    duration: MOTION_MS.popOut / 1000,
    ease: MOTION_EASE.exit,
  },
} satisfies Transition;

export const INLINE_EXPAND_OPEN_EVENT = "splayflo:inline-expand-open";
