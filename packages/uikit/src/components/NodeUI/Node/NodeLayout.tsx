import {
  type MotionStyle,
  type MotionValue,
  motion,
  useSpring,
} from "motion/react";
import { type ReactNode, useLayoutEffect } from "react";
import { MOTION_SPRING, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";

export type NodeCardLayout = "compact" | "wide";

/** Sets the card width and gives its body a named container for reflow. */
export function NodeLayout({
  children,
  className,
  layout,
}: {
  children: ReactNode;
  /** Set --node-compact-width and --node-wide-width with CSS lengths. */
  className: string;
  layout: NodeCardLayout;
}) {
  const reduced = useMotionReduced();
  const target = layout === "wide" ? 1 : 0;
  const progress = useSpring(target, MOTION_SPRING.resize);
  const style: MotionStyle & { "--node-layout-progress": MotionValue<number> } =
    {
      "--node-layout-progress": progress,
    };
  useLayoutEffect(() => {
    if (reduced) {
      progress.jump(target);
    } else {
      progress.set(target);
    }
  }, [progress, reduced, target]);

  return (
    <motion.div
      className={cn(
        "@container/node-card w-[calc(var(--node-compact-width)+(var(--node-wide-width)-var(--node-compact-width))*var(--node-layout-progress))]",
        className
      )}
      data-layout={layout}
      data-slot="node-layout"
      style={style}
    >
      {children}
    </motion.div>
  );
}
