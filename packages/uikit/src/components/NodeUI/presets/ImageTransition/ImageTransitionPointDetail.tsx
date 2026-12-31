import { motion } from "motion/react";
import { instantIfReduced, MOTION_PATTERNS, useMotionReduced } from "@/motion";
import type { ImageTransitionPoint } from "./ImageTransition.types";

/** The 96px image contains 12 source pixels, independent of inspection zoom. */
export function ImageTransitionPointDetail({
  src,
  point,
  width,
  height,
}: {
  src: string;
  point: ImageTransitionPoint;
  width: number;
  height: number;
}) {
  const reduced = useMotionReduced();
  const x = point.x * width,
    y = point.y * height;
  return (
    <motion.div
      {...MOTION_PATTERNS.popover}
      animate={{
        ...MOTION_PATTERNS.popover.animate,
        transition: instantIfReduced(
          MOTION_PATTERNS.popover.animate.transition,
          reduced
        ),
      }}
      aria-hidden
      className="pointer-events-none absolute top-2 right-2 z-10 flex w-[106px] flex-col gap-1 rounded-media border border-amber-300/60 bg-black/90 p-1 shadow-glass"
      data-slot="image-transition-point-detail"
      exit={{
        ...MOTION_PATTERNS.popover.exit,
        transition: instantIfReduced(
          MOTION_PATTERNS.popover.exit.transition,
          reduced
        ),
      }}
      initial={reduced ? false : MOTION_PATTERNS.popover.initial}
    >
      <svg
        aria-hidden
        className="aspect-square w-full rounded-sm bg-black [image-rendering:pixelated]"
        preserveAspectRatio="xMidYMid meet"
        viewBox={`${x - 6} ${y - 6} 12 12`}
      >
        <title>Magnified source pixels around the target</title>
        <image height={height} href={src} width={width} />
        <path
          className="stroke-black/90"
          d={`M${x - 3} ${y}h2M${x + 1} ${y}h2M${x} ${y - 3}v2M${x} ${y + 1}v2`}
          fill="none"
          strokeWidth={3}
          vectorEffect="non-scaling-stroke"
        />
        <path
          className="stroke-amber-300"
          d={`M${x - 3} ${y}h2M${x + 1} ${y}h2M${x} ${y - 3}v2M${x} ${y + 1}v2`}
          fill="none"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span className="text-center text-amber-100 text-xs">8× detail</span>
    </motion.div>
  );
}
