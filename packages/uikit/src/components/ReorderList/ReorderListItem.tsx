import { type HTMLMotionProps, motion, useIsPresent } from "motion/react";
import { useRef, useState } from "react";
import { useReleaseFocusOnExit } from "@/components/EditorOverlay/useReleaseFocusOnExit";
import { cn } from "@/utils/cn";

/** Leaving rows keep their pixels for exit but release all controls at once. */
export function ReorderListItem(props: HTMLMotionProps<"li">) {
  const present = useIsPresent();
  const root = useRef<HTMLLIElement>(null);
  const [moving, setMoving] = useState(false);
  useReleaseFocusOnExit(root, present);
  return (
    <motion.li
      {...props}
      aria-hidden={!present || undefined}
      className={cn(
        props.className,
        props.exit !== undefined && moving && "overflow-hidden"
      )}
      inert={!present}
      onAnimationComplete={(definition) => {
        setMoving(false);
        props.onAnimationComplete?.(definition);
      }}
      onAnimationStart={(definition) => {
        setMoving(true);
        props.onAnimationStart?.(definition);
      }}
      ref={root}
    />
  );
}
