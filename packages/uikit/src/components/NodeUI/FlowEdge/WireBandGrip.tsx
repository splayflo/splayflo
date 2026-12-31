import { motion, useIsPresent } from "motion/react";
import { useEffect, useRef } from "react";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";

/** The tie is a routing handle, never a node or a connection endpoint. */
export function WireBandGrip({
  id,
  x,
  y,
  top,
  bottom,
  count,
  readOnly,
}: {
  id: string;
  x: number;
  y: number;
  top: number;
  bottom: number;
  count: number;
  readOnly: boolean;
}) {
  const present = useIsPresent();
  const reduced = useMotionReduced();
  const ref = useRef<SVGGElement>(null);
  useEffect(() => {
    if (!present && document.activeElement === ref.current) {
      ref.current?.blur();
    }
  }, [present]);
  return (
    <motion.g
      {...MOTION_PATTERNS.popover}
      initial={reduced ? false : MOTION_PATTERNS.popover.initial}
    >
      {/* biome-ignore lint/a11y/useSemanticElements: an SVG grip shares its hit geometry with the routed wires; keyboard actions are handled by the canvas. */}
      <g
        aria-disabled={readOnly || !present}
        aria-label={`Wire band, ${count} ${count === 1 ? "wire" : "wires"}. Drag or use arrow keys to move. Delete to release.`}
        className={cn(
          "nodrag nopan cursor-grab outline-none transition-colors focus:text-primary active:cursor-grabbing",
          present && !readOnly ? "pointer-events-auto" : "pointer-events-none"
        )}
        data-wire-band={present && !readOnly ? id : undefined}
        ref={ref}
        role="button"
        tabIndex={readOnly || !present ? -1 : 0}
        transform={`translate(${x} ${y})`}
      >
        <title>Drag to move · Double-click to release wires</title>
        <rect
          className="fill-transparent"
          height={Math.max(32, bottom - top + 20)}
          width={28}
          x={-14}
          y={top - 10}
        />
        <rect
          className="fill-background stroke-[1.5] stroke-current"
          height={bottom - top + 12}
          rx={4}
          width={9}
          x={-4.5}
          y={top - 6}
        />
        <path
          className="stroke-[1] stroke-current opacity-50"
          d={`M -1 ${top - 2} V ${bottom + 2} M 1 ${top - 2} V ${bottom + 2}`}
        />
      </g>
    </motion.g>
  );
}
