import { MOTION_PATTERNS, useMotionReduced } from "@splayflo/uikit";
import type { NodeProps, NodeTypes } from "@xyflow/react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";

/** One registry's transient insertion marks, never written into its graph. */
export function createReplaceCoalesceEntry(Component: NodeTypes[string]) {
  const entering = new Set<string>();
  function EnteringCoalesce(props: NodeProps) {
    const [inserted] = useState(() => entering.has(props.id));
    const reduced = useMotionReduced();
    useEffect(() => {
      entering.delete(props.id);
    }, [props.id]);
    return (
      <motion.div
        {...MOTION_PATTERNS.nodeEnter}
        initial={
          inserted && !reduced ? MOTION_PATTERNS.nodeEnter.initial : false
        }
      >
        <Component {...props} />
      </motion.div>
    );
  }
  return {
    component: EnteringCoalesce,
    mark: (id: string) => {
      entering.add(id);
      // Gesture history flushes synchronously. Also retire an insertion undone
      // before mount so a later reload cannot inherit an abandoned mark.
      queueMicrotask(() => entering.delete(id));
    },
  };
}
