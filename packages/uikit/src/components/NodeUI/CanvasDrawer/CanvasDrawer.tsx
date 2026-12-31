import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { MOTION_PATTERNS, panelMotion } from "@/motion";
import type { CanvasDrawerProps } from "./CanvasDrawer.types";
import { CanvasDrawerItem } from "./CanvasDrawerItem";

export function CanvasDrawer({
  canvases,
  activeId,
  open,
  onOpenChange,
  onSelect,
  onCreate,
  onRename,
  onDelete,
  renamingId = null,
  footer,
}: CanvasDrawerProps) {
  React.useEffect(() => {
    if (!open) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      // A rename field claims its own Escape to cancel the edit.
      if (event.key === "Escape" && !event.defaultPrevented) {
        onOpenChange(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onOpenChange]);

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.div
            {...MOTION_PATTERNS.scrim}
            aria-hidden="true"
            className="absolute inset-0 z-20 bg-background/45 backdrop-blur-[1px]"
            onClick={() => onOpenChange(false)}
          />

          <motion.aside
            {...panelMotion("left")}
            aria-label="Canvases"
            className="absolute inset-y-0 left-0 z-30 flex w-72 flex-col gap-2 border-[var(--chip-border)] border-r bg-[var(--chip)] px-3 py-3 shadow-2xl backdrop-blur-xl"
            data-slot="canvas-drawer"
            role="dialog"
          >
            <div className="flex items-center justify-between gap-2 px-1 pb-1">
              <p className="text-muted-foreground text-section uppercase">
                Canvases
              </p>

              <button
                aria-label="Close"
                className="-mr-1 flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent/10 hover:text-foreground"
                onClick={() => onOpenChange(false)}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  className="size-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.75"
                  viewBox="0 0 24 24"
                >
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </div>

            <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-1">
              {canvases.map((canvas) => (
                <CanvasDrawerItem
                  canvas={canvas}
                  isActive={canvas.id === activeId}
                  key={canvas.id}
                  onDelete={onDelete}
                  onRename={onRename}
                  onSelect={onSelect}
                  startsRenaming={canvas.id === renamingId}
                />
              ))}

              {footer}
            </div>

            {onCreate ? (
              <button
                className="cursor-pointer rounded-xl border border-border border-dashed bg-background/70 px-3 py-2 text-left text-foreground text-sm transition-colors hover:bg-accent/10"
                onClick={onCreate}
                type="button"
              >
                New canvas
              </button>
            ) : null}
          </motion.aside>
        </>
      ) : null}
    </AnimatePresence>
  );
}
