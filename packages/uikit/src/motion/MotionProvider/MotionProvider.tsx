import { MotionConfig } from "motion/react";
import type * as React from "react";
import { MOTION_DEFAULT_TRANSITION } from "@/motion/constants";
import { usePrefersReducedMotion } from "@/motion/usePrefersReducedMotion";

export function MotionProvider({
  children,
  reduced,
}: {
  children: React.ReactNode;
  reduced?: boolean;
}): React.ReactElement {
  const system = usePrefersReducedMotion();
  return (
    <MotionConfig
      // Layout animations ignore skipAnimations and reduce only through
      // reducedMotion, so a forced `reduced` forces it too.
      reducedMotion={reduced === true ? "always" : "user"}
      skipAnimations={reduced ?? system}
      transition={MOTION_DEFAULT_TRANSITION}
    >
      {children}
    </MotionConfig>
  );
}
