import { useStore } from "@nanostores/react";
import { motion, useMotionValue } from "motion/react";
import * as React from "react";
import { NodeAction } from "@/components/NodeUI/Node";
import { X } from "@/icons";
import { clampDockedPanelWidth } from "./clampDockedPanelWidth";
import {
  DOCKED_PANEL_KEY_STEP_PX,
  DOCKED_PANEL_MAX_WIDTH_PX,
  DOCKED_PANEL_MIN_WIDTH_PX,
} from "./constants";
import { dockedPanelWidth } from "./dockedPanelWidth";

export type DockedPanelProps = {
  title: string;
  onClose(): void;
  children: React.ReactNode;
};

/**
 * A full-height glass column docked beside the canvas, with a grip on its left
 * edge that sets its width. The width is a runtime value, so it goes through
 * motion's `style` channel; the store is written on release, not on every move.
 */
export function DockedPanel({ title, onClose, children }: DockedPanelProps) {
  const stored = clampDockedPanelWidth(useStore(dockedPanelWidth));
  const width = useMotionValue(stored);
  const [shown, setShown] = React.useState(stored);
  const dragging = React.useRef(false);
  const stopDrag = React.useRef<(() => void) | null>(null);

  const show = React.useCallback(
    (next: number) => {
      const clamped = clampDockedPanelWidth(next);
      width.set(clamped);
      setShown(clamped);
      return clamped;
    },
    [width]
  );

  // Another tab or the store changed the width, and no drag is in flight.
  React.useEffect(() => {
    if (!dragging.current) {
      show(stored);
    }
  }, [stored, show]);

  React.useEffect(() => () => stopDrag.current?.(), []);

  const onGripPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = width.get();
    dragging.current = true;
    const onMove = (move: PointerEvent) => {
      show(startWidth + startX - move.clientX);
    };
    const finish = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      stopDrag.current = null;
      dragging.current = false;
      dockedPanelWidth.set(width.get());
    };
    stopDrag.current = finish;
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  };

  const onGripKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    let direction = 0;
    if (event.key === "ArrowLeft") {
      direction = 1;
    } else if (event.key === "ArrowRight") {
      direction = -1;
    }
    if (direction === 0) {
      return;
    }
    event.preventDefault();
    dockedPanelWidth.set(
      show(width.get() + direction * DOCKED_PANEL_KEY_STEP_PX)
    );
  };

  return (
    <motion.aside
      aria-label={title}
      className="relative flex h-full shrink-0 flex-col border-glass-border-strong border-l bg-glass-bg-heavy text-foreground backdrop-blur-md"
      data-slot="flow-side-panel"
      onKeyDown={(event) => {
        if (event.key === "Escape" && !event.defaultPrevented) {
          // Handled: a listener further out (the canvas's) leaves it alone.
          event.preventDefault();
          onClose();
        }
      }}
      style={{ width }}
    >
      {/* The focusable window splitter of the WAI-ARIA pattern: <hr> cannot take focus or a value. */}
      {/* biome-ignore lint/a11y/useSemanticElements: see above */}
      <div
        aria-label="Resize panel"
        aria-orientation="vertical"
        aria-valuemax={DOCKED_PANEL_MAX_WIDTH_PX}
        aria-valuemin={DOCKED_PANEL_MIN_WIDTH_PX}
        aria-valuenow={shown}
        className="absolute inset-y-0 left-0 z-10 w-1.5 cursor-col-resize touch-none transition-colors hover:bg-glass-border-strong focus-visible:bg-ring/60 focus-visible:outline-none"
        onKeyDown={onGripKeyDown}
        onPointerDown={onGripPointerDown}
        role="separator"
        tabIndex={0}
      />
      {/* 48px: the close square sits 10px from the top and 10px from the right edge. */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-glass-inset-border border-b pr-2.5 pl-4">
        <h2 className="min-w-0 flex-1 truncate font-medium text-sm">{title}</h2>
        <NodeAction aria-label="Close panel" onClick={onClose}>
          <X />
        </NodeAction>
      </header>
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </motion.aside>
  );
}
