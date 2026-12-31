import { AnimatePresence, motion } from "motion/react";
import type { ReactNode } from "react";
import * as React from "react";
import { createPortal } from "react-dom";
import { useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { useOutsidePress } from "@/utils/useOutsidePress";
import { clampPopCenter } from "./clampPopCenter";
import {
  INLINE_EXPAND_OPEN_EVENT,
  POP_BORDER_PX,
  POP_CLOSE_TRANSITION,
  POP_OPEN_TRANSITION,
  POP_VIEWPORT_MARGIN_PX,
} from "./constants";
import { ghostPopGeometry } from "./ghostPopGeometry";
import { moveKeepingFocus } from "./moveKeepingFocus";
import { popTargetSize } from "./popTargetSize";

export type InlineExpandRenderArgs = {
  popped: boolean;
  /** The shell is folding back with the content still in it (`holdOnClose`). */
  closing: boolean;
  /** Popped, and the shell has finished growing: work that would stutter the growth can start. */
  settled: boolean;
  /** The size the shell grows to, in screen pixels, border included. */
  targetSize: { w: number; h: number };
};

/** Opens the pop from outside the field (`InlineExpandProps.handle`). */
export type InlineExpandHandle = { open: () => void; close: () => void };

export type InlineExpandProps = {
  children: ReactNode | ((args: InlineExpandRenderArgs) => ReactNode);
  className?: string;
  overlayOpen?: boolean;
  /** Never pop — e.g. a read-only field that has nothing to edit in place. */
  disabled?: boolean;
  /**
   * Called once each time the pop closes: blur, a press outside, Escape, or
   * another field popping. Leaving the pop is leaving the field, and some of
   * those ways never move focus, so a blur handler alone misses them.
   */
  onCollapse?: () => void;
  /**
   * Called once each time a close has finished: the shell has folded back and
   * left the page. Work that would stutter the fold (a heavy redraw of what
   * the slot shows) waits for this rather than `onCollapse`.
   */
  onCollapseEnd?: () => void;
  /**
   * The pop's smallest size in viewport pixels; absent, a prompt's 360×230.
   * A field that needs more room than a prompt (a timeline) asks for it.
   */
  popMinSize?: { w: number; h: number };
  /** Media hosts can fit an exact target to the viewport, including their chrome. */
  popSize?: { w: number; h: number };
  /** Cap the popped target at the current viewport, with room for its controls. */
  fitViewport?: boolean;
  /**
   * Never pops from focus or a press on the field: only through `handle`.
   * For a field whose presses do something else in place (the keyframe
   * strip drags its pictures on the card), opened by a button beside it.
   */
  manual?: boolean;
  /** `open()` pops the field, as focus or a press would. */
  handle?: React.Ref<InlineExpandHandle>;
  /**
   * Keeps what the pop shows inside the shell while it folds back, instead of
   * putting it back in the slot at once, and tells the render prop (`closing`).
   * For content with nothing of its own to go back to in the slot (the live
   * 3D view, which hands the shell a picture of its last frame), so the shell
   * never folds empty.
   */
  holdOnClose?: boolean;
};

function isRenderProp(
  children: InlineExpandProps["children"]
): children is (args: InlineExpandRenderArgs) => ReactNode {
  return typeof children === "function";
}

function isControlTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest("button, [data-inline-expand-focus-portal]") !== null
  );
}

function isFocusableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      'input, textarea, select, button, a[href], [contenteditable="true"], [tabindex]'
    ) !== null
  );
}

export function InlineExpand({
  children,
  className,
  overlayOpen = false,
  disabled = false,
  onCollapse,
  onCollapseEnd,
  popMinSize,
  popSize,
  fitViewport = false,
  manual = false,
  handle,
  holdOnClose = false,
}: InlineExpandProps) {
  const [popped, setPopped] = React.useState(false);
  const [portaled, setPortaled] = React.useState(false);
  const [center, setCenter] = React.useState({ x: 0, y: 0 });
  const [fromSize, setFromSize] = React.useState({ w: 0, h: 0 });
  const [popupViewport, setPopupViewport] = React.useState<{
    w: number;
    h: number;
  }>();
  const [home, setHome] = React.useState({
    center: { x: 0, y: 0 },
    size: { w: 0, h: 0 },
  });
  // The shell clips its content while it grows or shrinks (`expand`'s rule:
  // clip only while moving): until it reaches its size the field is taller
  // than it, and would scroll inside it.
  const [shellMoving, setShellMoving] = React.useState(false);
  // Layout height of the slot when the field left it, held while it is out.
  const [heldHeight, setHeldHeight] = React.useState(0);
  const ghostRef = React.useRef<HTMLDivElement>(null);
  const popRef = React.useRef<HTMLDivElement>(null);
  const poppedRef = React.useRef(false);
  const movingRef = React.useRef(false);
  const armedPointerIdRef = React.useRef<number | null>(null);
  const pointersDownRef = React.useRef(new Set<number>());
  // The children render into this one node for the life of the component,
  // and it moves between the ghost and the pop shell. A pop or a collapse
  // then never remounts them: for the Markdown editor, a remount meant a new
  // Tiptap instance, a full parse, and a full ProseMirror render per click.
  // `contents` keeps the node out of layout.
  const [host] = React.useState(() => {
    if (typeof document === "undefined") {
      return null;
    }
    const node = document.createElement("div");
    node.className = "contents";
    return node;
  });
  const instanceId = React.useId();
  const closePopRef = React.useRef<() => void>(() => {
    /* assigned after closePop */
  });
  const onCollapseRef = React.useRef(onCollapse);
  onCollapseRef.current = onCollapse;
  const onCollapseEndRef = React.useRef(onCollapseEnd);
  onCollapseEndRef.current = onCollapseEnd;
  // A close is under way until the shell leaves the page.
  const closingRef = React.useRef(false);
  const reduced = useMotionReduced();

  poppedRef.current = popped;

  React.useEffect(() => {
    if (!(fitViewport && portaled)) {
      return;
    }
    function resize() {
      setPopupViewport({ w: window.innerWidth, h: window.innerHeight });
    }
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [fitViewport, portaled]);

  React.useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      pointersDownRef.current.add(event.pointerId);
    }
    function onPointerUp(event: PointerEvent) {
      pointersDownRef.current.delete(event.pointerId);
    }
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("pointerup", onPointerUp, true);
    window.addEventListener("pointercancel", onPointerUp, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("pointerup", onPointerUp, true);
      window.removeEventListener("pointercancel", onPointerUp, true);
    };
  }, []);

  function measureGhost() {
    const el = ghostRef.current;
    if (!el) {
      return null;
    }
    return ghostPopGeometry(el.getBoundingClientRect());
  }

  function openPop() {
    if (disabled || poppedRef.current) {
      return;
    }
    const measured = measureGhost();
    if (!measured) {
      return;
    }
    window.dispatchEvent(
      new CustomEvent(INLINE_EXPAND_OPEN_EVENT, { detail: instanceId })
    );
    setCenter(measured.center);
    setFromSize(measured.size);
    if (fitViewport) {
      setPopupViewport({ w: window.innerWidth, h: window.innerHeight });
    }
    setHome(measured);
    // offsetHeight, not the measured rect: the rect is scaled by canvas zoom,
    // and the strut lives inside the zoomed card.
    setHeldHeight(ghostRef.current?.offsetHeight ?? 0);
    // Clipped from its first frame: motion reports the animation's start a
    // frame or two after the shell mounts at the slot's size.
    setShellMoving(true);
    closingRef.current = false;
    setPortaled(true);
    setPopped(true);
  }

  function closePop() {
    const measured = measureGhost();
    if (measured) {
      setHome(measured);
    }
    setPopped(false);
    if (!poppedRef.current) {
      return;
    }
    setShellMoving(true);
    // Cleared now, not at the next render: a blur and the outside press that
    // caused it both close the pop, and only the first one is the collapse.
    poppedRef.current = false;
    closingRef.current = true;
    onCollapseRef.current?.();
  }

  closePopRef.current = closePop;

  React.useImperativeHandle(handle, () => ({
    open: openPop,
    close: () => closePopRef.current(),
  }));

  // Blur alone misses a press that keeps focus where it is: a target that
  // prevents the default mouse-down, or a tap on iPad Safari.
  const outsidePress = useOutsidePress(popped && !overlayOpen, () => {
    closePopRef.current();
  });

  React.useEffect(() => {
    function onPeerOpen(event: Event) {
      if (!(event instanceof CustomEvent)) {
        return;
      }
      if (event.detail === instanceId) {
        return;
      }
      if (!poppedRef.current) {
        return;
      }
      closePopRef.current();
    }
    window.addEventListener(INLINE_EXPAND_OPEN_EVENT, onPeerOpen);
    return () => {
      window.removeEventListener(INLINE_EXPAND_OPEN_EVENT, onPeerOpen);
    };
  }, [instanceId]);

  React.useEffect(() => {
    if (popped || !portaled || !reduced) {
      return;
    }
    // A jump has no animation to finish. Animated closes return on completion,
    // not a wall-clock timer that can beat the last animation frame.
    setPortaled(false);
  }, [popped, portaled, reduced]);

  React.useEffect(() => {
    if (portaled || !closingRef.current) {
      return;
    }
    closingRef.current = false;
    onCollapseEndRef.current?.();
  }, [portaled]);

  function handlePopAnimationComplete() {
    setShellMoving(false);
    if (poppedRef.current) {
      return;
    }
    setPortaled(false);
  }

  // Held content stays in the shell until it leaves the page.
  const inShell = popped || (holdOnClose && portaled);
  React.useLayoutEffect(() => {
    const slot = inShell ? popRef.current : ghostRef.current;
    if (!(host && slot) || host.parentNode === slot) {
      return;
    }
    const returning = !inShell && host.parentNode !== null;
    // Chrome fires blur when the move takes the focused field out of the
    // document. That blur is not the user leaving the field.
    movingRef.current = true;
    if (popped) {
      moveKeepingFocus(host, slot);
    } else {
      slot.appendChild(host);
    }
    movingRef.current = false;
    // A slot sized by its content changes height with what was typed in the
    // pop. The collapse aims at the field as it now sits, before first paint.
    if (returning) {
      const measured = measureGhost();
      if (measured) {
        setHome(measured);
      }
    }
  }, [host, inShell, popped]);

  React.useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return;
      }
      if (overlayOpen) {
        return;
      }
      if (!popped) {
        return;
      }
      closePop();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [overlayOpen, popped]);

  const targetSize = popSize ?? popTargetSize(fromSize, popMinSize);
  const viewport =
    typeof window === "undefined"
      ? undefined
      : ((fitViewport ? popupViewport : undefined) ?? {
          w: window.innerWidth,
          h: window.innerHeight,
        });
  const toSize =
    fitViewport && viewport
      ? {
          w: Math.min(
            targetSize.w,
            Math.max(1, viewport.w - 2 * POP_VIEWPORT_MARGIN_PX)
          ),
          h: Math.min(
            targetSize.h,
            Math.max(1, viewport.h - 2 * POP_VIEWPORT_MARGIN_PX)
          ),
        }
      : targetSize;
  // A held editor returns to the slot's content box, inside the shell border.
  const homeBorder = holdOnClose ? 2 * POP_BORDER_PX : 0;
  const resolvedChildren = isRenderProp(children)
    ? children({
        popped,
        closing: inShell && !popped,
        // Under reduce motion the shell jumps to its size, and motion reports
        // no animation's end.
        settled: popped && (!shellMoving || reduced),
        targetSize: toSize,
      })
    : children;

  const wrappedChildren = (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: catch bubbling focus/pointer from the child widget
    // biome-ignore lint/a11y/noStaticElementInteractions: catch bubbling focus/pointer from the child widget
    <div
      className="relative flex h-full min-h-0 flex-1 flex-col"
      onBlur={(event) => {
        if (overlayOpen || movingRef.current) {
          return;
        }
        const next = event.relatedTarget;
        // A pointer can clear focus without leaving the viewer. During a press
        // the outside-press handler knows which side of the shell was hit.
        if (manual && next === null && pointersDownRef.current.size > 0) {
          return;
        }
        if (
          next instanceof Element &&
          next.closest(
            '[data-slot="inline-expand-pop"], [data-inline-expand-focus-portal]'
          )
        ) {
          return;
        }
        closePop();
      }}
      onFocus={(event) => {
        if (manual || isControlTarget(event.target)) {
          return;
        }
        if (armedPointerIdRef.current !== null) {
          return;
        }
        if (pointersDownRef.current.size > 0) {
          return;
        }
        openPop();
      }}
      onMouseDown={(event) => {
        // A press on padding or the empty area under the text would move
        // focus to <body>, and blur would read it as an outside click. Keep
        // focus in the field instead.
        if (popped && !isFocusableTarget(event.target)) {
          event.preventDefault();
        }
      }}
      onPointerCancel={() => {
        armedPointerIdRef.current = null;
      }}
      onPointerDown={(event) => {
        if (isControlTarget(event.target)) {
          return;
        }
        armedPointerIdRef.current = event.pointerId;
      }}
      onPointerDownCapture={outsidePress.onPointerDownCapture}
      onPointerUp={(event) => {
        if (isControlTarget(event.target)) {
          armedPointerIdRef.current = null;
          return;
        }
        const armed = armedPointerIdRef.current === event.pointerId;
        armedPointerIdRef.current = null;
        if (armed && !manual) {
          openPop();
        }
      }}
    >
      {resolvedChildren}
    </div>
  );

  // The pop grows from the slot's center and settles inside the window, so a
  // field near an edge never pops partly off screen. Only the popped target
  // moves: the pop starts at the slot and closes back onto it.
  const toCenter = viewport
    ? clampPopCenter(center, toSize, viewport, POP_VIEWPORT_MARGIN_PX)
    : center;

  const popLayer =
    typeof document !== "undefined" && portaled
      ? createPortal(
          <div className="pointer-events-none fixed inset-0 z-40">
            <AnimatePresence>
              <motion.div
                animate={
                  popped
                    ? {
                        height: toSize.h,
                        left: toCenter.x,
                        minHeight: toSize.h,
                        minWidth: toSize.w,
                        opacity: 1,
                        top: toCenter.y,
                        width: toSize.w,
                      }
                    : {
                        height: home.size.h + homeBorder,
                        left: home.center.x,
                        minHeight: home.size.h + homeBorder,
                        minWidth: home.size.w + homeBorder,
                        opacity: holdOnClose ? 1 : 0,
                        top: home.center.y,
                        width: home.size.w + homeBorder,
                      }
                }
                className={cn(
                  "nodrag nopan nowheel pointer-events-auto absolute flex flex-col rounded-field border border-glass-inset-border bg-glass-bg-heavy shadow-glass backdrop-blur-[16px]",
                  popSize && "min-h-0! min-w-0!",
                  // Under reduce motion the shell jumps to its size, and motion
                  // reports no animation's end to release a clip.
                  shellMoving && !reduced
                    ? "overflow-hidden"
                    : "overflow-y-auto"
                )}
                data-slot="inline-expand-pop"
                data-target-height={toSize.h}
                data-target-width={toSize.w}
                initial={
                  reduced
                    ? false
                    : {
                        height: fromSize.h,
                        left: center.x,
                        minHeight: fromSize.h,
                        minWidth: fromSize.w,
                        opacity: 1,
                        top: center.y,
                        width: fromSize.w,
                      }
                }
                // Under reduce motion the pop mounts at its target: skipped
                // animations still paint one frame at `initial`.
                key="pop"
                onAnimationComplete={handlePopAnimationComplete}
                onAnimationStart={() => setShellMoving(true)}
                onMouseDown={(event) => {
                  // A press on the shell around the field. Presses inside the
                  // field reach the children's wrapper, not this handler.
                  if (!isFocusableTarget(event.target)) {
                    event.preventDefault();
                  }
                }}
                onPointerDownCapture={outsidePress.onPointerDownCapture}
                ref={popRef}
                style={{
                  x: "-50%",
                  y: "-50%",
                }}
                transition={popped ? POP_OPEN_TRANSITION : POP_CLOSE_TRANSITION}
              />
            </AnimatePresence>
          </div>,
          document.body
        )
      : null;

  // The outer portal adds no DOM. It puts document.body, where the pop shell
  // lives, among the React ancestors of the host portal. React listens on
  // every portal container; without it, the listener on body would dispatch
  // each event inside the popped field a second time, along the shell's
  // ancestors.
  const childLayer = host
    ? createPortal(createPortal(wrappedChildren, host), document.body)
    : null;

  return (
    <>
      <div
        aria-hidden={inShell ? true : undefined}
        className={cn(
          "relative flex min-h-0 flex-col overflow-y-auto",
          className
        )}
        data-slot="inline-expand-ghost"
        ref={ghostRef}
      >
        {/* Holds an empty slot at its height while the field is out, so a
            slot sized by its content does not reflow the card under the pop.
            An SVG takes the runtime height as an attribute. */}
        {inShell ? (
          <svg
            aria-hidden="true"
            className="block shrink-0"
            data-slot="inline-expand-strut"
            height={heldHeight}
            width={0}
          />
        ) : null}
      </div>
      {childLayer}
      {popLayer}
    </>
  );
}
