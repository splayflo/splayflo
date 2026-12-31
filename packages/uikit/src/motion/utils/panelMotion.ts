import type { Transition } from "motion/react";
import { MOTION_SPRING } from "@/motion/constants";

/** Slide-in panel props: off-screen at the given side, both ways on `settle`. */
export function panelMotion(side: "left" | "right"): {
  initial: { x: string };
  animate: { x: number; transition: Transition };
  exit: { x: string; transition: Transition };
} {
  const offscreen = side === "left" ? "-100%" : "100%";
  return {
    initial: { x: offscreen },
    animate: { x: 0, transition: MOTION_SPRING.settle },
    exit: { x: offscreen, transition: MOTION_SPRING.settle },
  };
}
