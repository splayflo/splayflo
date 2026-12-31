import { motion, type Variants } from "motion/react";
import * as React from "react";
import { MOTION_SPRING, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";

type SettleBoxProps = {
  children: React.ReactNode;
  className?: string;
};

/** The box's first child's layout width, which the canvas zoom does not scale. */
const contentWidth = (box: HTMLElement | null) => {
  const content = box?.firstElementChild;
  return content instanceof HTMLElement ? content.offsetWidth : 0;
};

/**
 * A footer control that arrives or leaves sideways: its width and opacity move
 * from 0 on the `settle` spring, the way Publish gives way to the Unpublish
 * confirm. The direct, keyed child of an `AnimatePresence`. It clips only while
 * it moves, holding that state itself as `ExpandBlock` does, so a leaving box
 * is clipped too.
 *
 * Both moves run between layout widths read when they start (`offsetWidth`),
 * never to or from `"auto"`: motion resolves `"auto"` from
 * `getBoundingClientRect`, which the canvas zoom scales, so the box settled
 * short and snapped. At rest the width is `"auto"`, so the control inside
 * moves its own width freely.
 */
export function SettleBox({ children, className }: SettleBoxProps) {
  const reduced = useMotionReduced();
  const [moving, setMoving] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const variants: Variants = {
    hidden: { width: 0, opacity: 0 },
    shown: () => ({
      width: contentWidth(boxRef.current),
      opacity: 1,
      transitionEnd: { width: "auto" },
    }),
    gone: () => ({
      width: [boxRef.current?.offsetWidth ?? 0, 0],
      opacity: 0,
    }),
  };
  return (
    <motion.div
      animate="shown"
      className={cn(className, moving && "[clip-path:inset(0)]")}
      exit="gone"
      initial={reduced ? false : "hidden"}
      onAnimationComplete={() => setMoving(false)}
      onAnimationStart={() => setMoving(true)}
      ref={boxRef}
      transition={MOTION_SPRING.settle}
      variants={variants}
    >
      {children}
    </motion.div>
  );
}
