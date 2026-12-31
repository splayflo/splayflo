import type { Transition } from "motion/react";

/** For imperative `animate(...)` calls, which `MotionConfig` does not reach. */
export function instantIfReduced<T extends Transition>(
  transition: T,
  reduced: boolean
): T | { duration: 0 } {
  return reduced ? { duration: 0 } : transition;
}
