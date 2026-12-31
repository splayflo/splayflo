import { motion, useIsPresent } from "motion/react";
import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "@/icons";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { useReleaseFocusOnExit } from "./useReleaseFocusOnExit";

export type EditorOverlayProps = {
  /** Dialog title, also its accessible name. */
  title: string;
  /**
   * `data-slot` on the overlay root. Each caller owns a distinct value so its
   * own focus/blur guards can find their overlay and no other.
   */
  dataSlot: string;
  onClose: () => void;
  /** Editor commands beside the title, before the shared close control. */
  headerActions?: React.ReactNode;
  /** The editing surface, stretched to fill the panel. */
  children: React.ReactNode;
  /** Optional action bar pinned under the editing surface. */
  footer?: React.ReactNode;
};

const stopEvent = (event: React.SyntheticEvent) => event.stopPropagation();

/** A file dropped on the overlay is not the canvas's to import, and the browser must not open it. */
const keepDrop = (event: React.DragEvent) => {
  event.preventDefault();
  event.stopPropagation();
};

/**
 * Fullscreen editing shell: portal, backdrop, titled panel, Escape to close.
 * Owns no editing state — the caller supplies the surface and any actions.
 * Mount it inside `AnimatePresence` so the closing copy can play its exit;
 * while it exits it takes no input and never closes twice.
 */
export function EditorOverlay({
  title,
  dataSlot,
  onClose,
  headerActions,
  children,
  footer,
}: EditorOverlayProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const present = useIsPresent();
  const reduced = useMotionReduced();
  useReleaseFocusOnExit(rootRef, present);

  // An Escape pressed inside the overlay closes it through the root's own
  // handler below; this one is for an Escape aimed anywhere else, such as the
  // page body, so one press never closes twice.
  React.useEffect(() => {
    if (!present) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      const root = rootRef.current;
      const inside =
        root !== null &&
        event.target instanceof Node &&
        root.contains(event.target);
      if (event.key === "Escape" && !inside) {
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, present]);

  if (typeof document === "undefined") {
    return null;
  }

  const close = () => {
    if (present) {
      onClose();
    }
  };

  const closeOnEscape = (event: React.KeyboardEvent) => {
    if (event.key === "Escape" && !event.defaultPrevented) {
      close();
      event.stopPropagation();
    }
  };

  return createPortal(
    // The overlay is portalled, but React still bubbles its events through the
    // tree it was rendered from (a card on a canvas): none of them is the
    // canvas's, so they stop here.
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: the root only keeps events from the tree that renders the portal
    // biome-ignore lint/a11y/noStaticElementInteractions: the root only keeps events from the tree that renders the portal
    <div
      className="fixed inset-0 z-50"
      data-slot={dataSlot}
      inert={!present}
      onClick={stopEvent}
      onContextMenu={stopEvent}
      onDoubleClick={stopEvent}
      onDragEnter={stopEvent}
      onDragOver={keepDrop}
      onDrop={keepDrop}
      onKeyDown={closeOnEscape}
      ref={rootRef}
    >
      <motion.div
        {...MOTION_PATTERNS.backdrop}
        aria-hidden="true"
        className="absolute inset-0 bg-background/80 backdrop-blur-sm"
        data-slot={`${dataSlot}-backdrop`}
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
          {headerActions && (
            <div className="flex min-w-0 flex-1 items-center justify-end gap-2">
              {headerActions}
            </div>
          )}
          <button
            aria-label="Close editor"
            className="ml-auto rounded p-1 text-muted-foreground transition-colors hover:bg-glass-inset-bg hover:text-foreground"
            onClick={close}
            type="button"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">{children}</div>
        {footer ? (
          <div
            className="flex items-center justify-between border-glass-inset-border border-t px-6 py-3"
            data-slot={`${dataSlot}-footer`}
          >
            {footer}
          </div>
        ) : null}
      </motion.div>
    </div>,
    document.body
  );
}
