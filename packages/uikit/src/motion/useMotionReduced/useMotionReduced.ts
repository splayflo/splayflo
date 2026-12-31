import { MotionConfigContext } from "motion/react";
import { useContext } from "react";

/** True under a `MotionProvider` that skips animations; false outside one. */
export function useMotionReduced(): boolean {
  return useContext(MotionConfigContext).skipAnimations === true;
}
