import { AnimatePresence, motion, useIsPresent } from "motion/react";
import * as React from "react";
import { createPortal } from "react-dom";
import { useReleaseFocusOnExit } from "@/components/EditorOverlay/useReleaseFocusOnExit";
import { ExpandBlock } from "@/components/ExpandBlock";
import { X } from "@/icons";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { VIEWER_READING_MEASURE } from "./constants";
import { resolveViewerRenderer } from "./renderers/registry";
import { ViewerActions } from "./ViewerActions";
import { ViewerDensityContext } from "./ViewerDensityContext";
import { ViewerContent } from "./ViewerNode";

type ViewerOverlayProps = {
  title: string;
  datatype: string;
  value: unknown;
  /** Gallery mode renders here instead of the single value. */
  collection?: React.ReactNode;
  content?: React.ReactNode;
  controls?: React.ReactNode;
  onPrevious?: () => void;
  onNext?: () => void;
  onClose: () => void;
};

/**
 * Mount it inside `AnimatePresence` so the closing copy can play its exit;
 * while it exits it takes no input and never closes twice.
 */
export function ViewerOverlay({
  title,
  datatype,
  value,
  collection,
  content,
  controls,
  onPrevious,
  onNext,
  onClose,
}: ViewerOverlayProps) {
  const fit = resolveViewerRenderer(datatype)?.fit ?? "measure";
  const present = useIsPresent();
  const reduced = useMotionReduced();
  const rootRef = React.useRef<HTMLDivElement>(null);
  useReleaseFocusOnExit(rootRef, present);

  React.useEffect(() => {
    if (!present) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, textarea, select, [contenteditable="true"]'
          ))
      ) {
        return;
      }
      if (event.key === "Escape") {
        onClose();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        onPrevious?.();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        onNext?.();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onNext, onPrevious, present]);

  if (typeof document === "undefined") {
    return null;
  }

  const close = () => {
    if (present) {
      onClose();
    }
  };

  return createPortal(
    <ViewerDensityContext.Provider value="expanded">
      <div
        className="fixed inset-0 z-50"
        data-slot="viewer-overlay"
        inert={!present}
        ref={rootRef}
      >
        <motion.div
          {...MOTION_PATTERNS.backdrop}
          aria-hidden="true"
          className="absolute inset-0 bg-background/80 backdrop-blur-sm"
          initial={reduced ? false : MOTION_PATTERNS.backdrop.initial}
          onClick={close}
        />
        <motion.div
          {...MOTION_PATTERNS.overlay}
          aria-label={title}
          aria-modal="true"
          className="absolute inset-4 flex flex-col rounded-2xl border border-glass-inset-border bg-glass-bg/95 text-foreground shadow-2xl backdrop-blur-md"
          initial={reduced ? false : MOTION_PATTERNS.overlay.initial}
          role="dialog"
        >
          <div className="flex items-center gap-2 border-glass-inset-border border-b px-4 py-3">
            <p className="font-medium text-sm">{title}</p>
            <div className="ml-auto flex items-center gap-1">
              <ViewerActions datatype={datatype} value={value} />
              <button
                aria-label="Close viewer"
                className="rounded p-1 text-muted-foreground transition-colors hover:bg-glass-inset-bg hover:text-foreground"
                onClick={close}
                type="button"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>
          <AnimatePresence initial={false}>
            {controls ? (
              <ExpandBlock className="px-6 pt-4" key="comparison-controls">
                {controls}
              </ExpandBlock>
            ) : null}
          </AnimatePresence>
          {collection ? (
            // The collection owns its own scrolling, so the overlay must not
            // center it — centering pushed the index column out of reach once a
            // wide payload grew the reading pane.
            <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
              {collection}
            </div>
          ) : content ? (
            <div className="flex min-h-0 flex-1 flex-col px-6 py-4">
              {content}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto px-6 py-4">
              <div
                className={cn(
                  "w-full",
                  fit === "measure" && VIEWER_READING_MEASURE
                )}
                data-slot="viewer-overlay-column"
              >
                <ViewerContent datatype={datatype} value={value} />
              </div>
            </div>
          )}
        </motion.div>
      </div>
    </ViewerDensityContext.Provider>,
    document.body
  );
}
