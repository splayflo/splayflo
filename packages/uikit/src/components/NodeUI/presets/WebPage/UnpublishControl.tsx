import { motion } from "motion/react";
import * as React from "react";
import { Node } from "@/components/NodeUI/Node";
import { LoaderCircle } from "@/icons";
import { MOTION_SPRING } from "@/motion";
import { cn } from "@/utils/cn";
import { WEB_PAGE_WORDS } from "./constants";
import { useContentWidth } from "./useContentWidth/useContentWidth";

type UnpublishControlProps = {
  onUnpublish: () => void;
  /** The confirm is up, so the footer's other control can give way. */
  onAskingChange: (asking: boolean) => void;
  /** Shown but off, as while a republish runs. */
  disabled?: boolean;
  /** The page is being taken down: the button spins, as Publish does. */
  busy?: boolean;
};

/**
 * Unpublish, which turns in place into "Take the page down?" with Unpublish
 * and Cancel, as `CanvasDrawerItem`'s delete turns into its confirm: one box
 * whose width moves on the `settle` spring between the button's and the
 * confirm's, clipped only while it moves. The confirm's words outlive a Cancel
 * until the box has shrunk, so the shrink starts from their width; meanwhile
 * they are inert. Confirming swaps them for the busy button at once, and the
 * box settles from the confirm's width to the button's in one move. Every
 * width is a layout width (`useContentWidth`), so on a zoomed canvas the box
 * settles where it rests.
 */
export function UnpublishControl({
  onUnpublish,
  onAskingChange,
  disabled = false,
  busy = false,
}: UnpublishControlProps) {
  const [confirming, setConfirming] = React.useState(false);
  const [showsConfirm, setShowsConfirm] = React.useState(false);
  // The Unpublish button's own width, the box's width at rest.
  const [restWidth, setRestWidth] = React.useState<number | null>(null);
  const [moving, setMoving] = React.useState(false);
  const boxRef = React.useRef<HTMLDivElement>(null);
  const contentWidth = useContentWidth(boxRef);
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const unpublishRef = React.useRef<HTMLButtonElement>(null);
  const returnsFocus = React.useRef(false);

  React.useEffect(() => {
    onAskingChange(confirming);
  }, [confirming, onAskingChange]);

  const close = () => {
    setConfirming(false);
    // Without a measured rest width there is no shrink to wait for.
    if (restWidth === null) {
      setShowsConfirm(false);
    }
  };

  React.useLayoutEffect(() => {
    if (showsConfirm) {
      cancelRef.current?.focus();
      return;
    }
    const width = unpublishRef.current?.offsetWidth ?? 0;
    if (width > 0) {
      setRestWidth(width);
    }
    if (returnsFocus.current) {
      returnsFocus.current = false;
      unpublishRef.current?.focus();
    }
  }, [showsConfirm]);

  // A Cancel shrinks to the button while the confirm's words still show.
  const width = showsConfirm && !confirming ? restWidth : contentWidth;

  return (
    <motion.div
      animate={width === null ? {} : { width }}
      className={cn(
        "flex shrink-0 items-center justify-end gap-2",
        // Clipped only while the width moves, as `ExpandBlock` is.
        moving && "[clip-path:inset(0)]"
      )}
      data-slot="web-page-unpublish"
      initial={false}
      onAnimationComplete={() => {
        setMoving(false);
        if (!confirming) {
          setShowsConfirm(false);
        }
      }}
      onAnimationStart={() => setMoving(true)}
      ref={boxRef}
      transition={MOTION_SPRING.settle}
    >
      {showsConfirm ? (
        <div
          aria-hidden={confirming ? undefined : true}
          className="flex shrink-0 items-center gap-2"
          inert={!confirming}
        >
          <span className="whitespace-nowrap font-medium text-badge-danger-text text-xs">
            {WEB_PAGE_WORDS.confirmUnpublish}
          </span>
          <Node.Action
            className="border-badge-danger-border bg-badge-danger-bg text-badge-danger-text"
            onClick={() => {
              // The busy button takes the confirm's place in this render.
              setConfirming(false);
              setShowsConfirm(false);
              onUnpublish();
            }}
            shape="text"
            tone="danger"
          >
            {WEB_PAGE_WORDS.unpublish}
          </Node.Action>
          <Node.Action
            onClick={() => {
              returnsFocus.current = true;
              close();
            }}
            ref={cancelRef}
            shape="text"
          >
            {WEB_PAGE_WORDS.cancel}
          </Node.Action>
        </div>
      ) : (
        <Node.Action
          disabled={disabled}
          onClick={() => {
            setConfirming(true);
            setShowsConfirm(true);
          }}
          ref={unpublishRef}
          shape="text"
          tone="danger"
        >
          {busy ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
          {WEB_PAGE_WORDS.unpublish}
        </Node.Action>
      )}
    </motion.div>
  );
}
