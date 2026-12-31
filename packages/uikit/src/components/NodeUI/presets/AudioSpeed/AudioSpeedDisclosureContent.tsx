import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { instantIfReduced, MOTION_SPRING, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";

export function AudioSpeedDisclosureContent({
  children,
  id,
  open,
}: {
  children: ReactNode;
  id: string;
  open: boolean;
}) {
  const reduced = useMotionReduced();
  const [moving, setMoving] = useState(false);

  return (
    <motion.div
      animate={{
        gridTemplateRows: open ? "1fr" : "0fr",
        opacity: open ? 1 : 0,
      }}
      className="grid"
      id={id}
      inert={!open}
      initial={false}
      onAnimationComplete={() => setMoving(false)}
      onAnimationStart={() => setMoving(true)}
      transition={instantIfReduced(MOTION_SPRING.resize, reduced)}
    >
      {/* The grid follows live content height, including padding and late measurements. */}
      <div className={cn("min-h-0", (!open || moving) && "overflow-clip")}>
        {children}
      </div>
    </motion.div>
  );
}
