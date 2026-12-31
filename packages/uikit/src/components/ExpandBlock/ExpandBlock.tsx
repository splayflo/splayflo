import { motion, useIsPresent } from "motion/react";
import * as React from "react";
import {
  MOTION_PATTERNS,
  MOTION_WHOLE_REVEAL,
  useMotionReduced,
} from "@/motion";
import { cn } from "@/utils/cn";
import { WHOLE_REVEAL } from "./constants";

// An intrinsic track follows layout size. Motion's height: auto resolver reads
// the viewport box, which includes an ancestor's scale (such as canvas zoom).
const expandTrack = {
  initial: { gridTemplateRows: "0fr", opacity: 0 },
  animate: {
    gridTemplateRows: "1fr",
    opacity: 1,
    transition: MOTION_PATTERNS.expand.animate.transition,
  },
  exit: {
    gridTemplateRows: "0fr",
    opacity: 0,
    transition: MOTION_PATTERNS.expand.exit.transition,
  },
};

export type ExpandBlockProps = {
  /** Use a list item inside a list, or phrasing content inside a button. */
  as?: "div" | "li" | "span";
  children: React.ReactNode;
  className?: string;
  /** Place the block itself in its parent's layout. */
  containerClassName?: string;
  /** Keep native fields and their borders whole instead of clipping a reveal. */
  reveal?: "clip" | "whole";
};

/**
 * A block inside a card that appears or leaves on the `expand` pattern, the
 * direct child of an `AnimatePresence` (give it a `key`). It clips only while
 * it moves. The moving state lives here, inside the block: a leaving child is
 * drawn from the element `AnimatePresence` kept when it left, so state held by
 * the parent never reaches it, and the clip would be missing on the way out.
 */
export function ExpandBlock({
  as = "div",
  children,
  className,
  containerClassName,
  reveal = "clip",
}: ExpandBlockProps) {
  const reduced = useMotionReduced();
  const present = useIsPresent();
  const [moving, setMoving] = React.useState(false);
  const Element = as;
  const MotionElement = motion[as];
  const Inside = as === "span" ? "span" : "div";
  const MotionInside = motion[Inside];
  if (reduced) {
    return (
      <Element
        className={cn(containerClassName, className)}
        data-slot="expand-block"
      >
        {children}
      </Element>
    );
  }
  if (reveal === WHOLE_REVEAL) {
    return (
      <MotionElement
        animate="open"
        aria-hidden={moving || !present}
        className={cn("grid min-w-0", containerClassName)}
        data-slot="expand-block"
        exit="closed"
        inert={moving || !present}
        initial="closed"
        onAnimationComplete={() => setMoving(false)}
        onAnimationStart={() => setMoving(true)}
        variants={MOTION_WHOLE_REVEAL.container}
      >
        <MotionInside
          className="min-h-0 min-w-0"
          variants={MOTION_WHOLE_REVEAL.content}
        >
          {className ? (
            <Inside className={className}>{children}</Inside>
          ) : (
            children
          )}
        </MotionInside>
      </MotionElement>
    );
  }
  return (
    <MotionElement
      {...expandTrack}
      aria-hidden={!present}
      className={cn(
        "grid min-w-0",
        containerClassName,
        (moving || !present) && "overflow-hidden"
      )}
      data-slot="expand-block"
      inert={!present}
      onAnimationComplete={() => setMoving(false)}
      onAnimationStart={() => setMoving(true)}
    >
      <Inside className="min-h-0 min-w-0">
        {className ? (
          <Inside className={className}>{children}</Inside>
        ) : (
          children
        )}
      </Inside>
    </MotionElement>
  );
}
