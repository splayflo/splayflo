import { useReactFlow } from "@xyflow/react";
import { motion } from "motion/react";
import { X } from "@/icons";
import { MOTION_PATTERNS } from "@/motion";

const BUTTON_SIZE = 20;

type EdgeDeleteButtonProps = {
  edgeId: string;
  x: number;
  y: number;
};

export function EdgeDeleteButton({ edgeId, x, y }: EdgeDeleteButtonProps) {
  const { deleteElements } = useReactFlow();

  return (
    <foreignObject
      data-slot="edge-delete-button"
      height={BUTTON_SIZE}
      width={BUTTON_SIZE}
      x={x - BUTTON_SIZE / 2}
      y={y - BUTTON_SIZE / 2}
    >
      <motion.button
        {...MOTION_PATTERNS.popover}
        aria-label="Delete edge"
        className="pointer-events-auto flex size-5 items-center justify-center rounded-full border border-glass-inset-border bg-[var(--wire-chip,var(--color-background))] p-[3px] text-muted-foreground transition-colors hover:border-badge-danger-border hover:bg-badge-danger-bg hover:text-badge-danger-text"
        onClick={() => {
          deleteElements({ edges: [{ id: edgeId }] }).catch(() => undefined);
        }}
        type="button"
      >
        <X className="size-3" />
      </motion.button>
    </foreignObject>
  );
}
