import { motion } from "motion/react";
import * as React from "react";
import { POP_CLOSE_TRANSITION } from "@/components/InlineExpand/constants";
import { useMotionReduced } from "@/motion";
import type { ModelRect } from "./types";

const percent = (rect: ModelRect) => ({
  left: `${rect.left}%`,
  top: `${rect.top}%`,
  width: `${rect.width}%`,
  height: `${rect.height}%`,
});

/**
 * The live view's last frame inside the shell as it folds back into the card
 * (`InlineExpand`'s `holdOnClose`): it moves from where the canvas was to
 * where the card's picture will be (`modelFoldRects`), on the pop's own close
 * timing, so the model shrinks into the card instead of the shell folding
 * empty. The frame is a canvas already drawn; it is shown, not copied.
 */
export function ModelFold({
  frame,
  from,
  to,
}: {
  frame: HTMLCanvasElement;
  from: ModelRect;
  to: ModelRect;
}) {
  const reduced = useMotionReduced();
  const holder = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const node = holder.current;
    if (!node) {
      return;
    }
    frame.className = "block size-full";
    node.replaceChildren(frame);
    return () => {
      node.replaceChildren();
    };
  }, [frame]);
  return (
    <motion.div
      animate={percent(to)}
      className="pointer-events-none absolute"
      data-slot="model-stage-fold"
      initial={reduced ? false : percent(from)}
      ref={holder}
      transition={POP_CLOSE_TRANSITION}
    />
  );
}
