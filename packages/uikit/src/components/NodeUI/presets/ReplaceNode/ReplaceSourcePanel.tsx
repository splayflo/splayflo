import { AnimatePresence, motion } from "motion/react";
import {
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Button, IconButton } from "@/components/Button";
import {
  InlineExpand,
  type InlineExpandHandle,
} from "@/components/InlineExpand";
import { POP_CLOSE_TRANSITION } from "@/components/InlineExpand/constants";
import {
  NODE_BODY_PAD_X_PX,
  NODE_SECTION_GAP_PX,
  NODE_SHELL_CONTROL_PX,
} from "@/components/NodeUI/Node/Node.tokens";
import { Maximize2, Minimize2 } from "@/icons";
import { instantIfReduced, MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import {
  KEY_ESCAPE,
  REGION_DELETE_KEYS,
  REGION_KEY_MOVES,
  REPLACE_SOURCE_POP_STACK_WIDTH_PX,
} from "./constants";
import { replaceSourcePopSize } from "./replaceSourcePopSize";
import type { ReplaceSourceImage } from "./types";

type SourceFold = { scale: number; width: number };

function SourceSurface({
  children,
  header,
  toolbar,
  popped,
  closing,
  fold,
  narrow,
  source,
  contentRef,
  onClose,
  onToggle,
  onEscape,
}: {
  children: ReactNode;
  header?: ReactNode;
  toolbar: ReactNode;
  popped: boolean;
  closing: boolean;
  fold: SourceFold | null;
  narrow: boolean;
  source: boolean;
  contentRef: RefObject<HTMLFieldSetElement | null>;
  onClose: () => void;
  onToggle: () => void;
  onEscape?: () => boolean;
}) {
  const reduced = useMotionReduced();
  useEffect(() => {
    if (popped) {
      const scene = contentRef.current?.querySelector(
        'svg[role="application"], [data-slot="image-comparison"] button[aria-pressed="true"]:not(:disabled)'
      );
      if (scene instanceof SVGElement || scene instanceof HTMLElement) {
        scene.focus({ preventScroll: true });
      }
    } else if (closing) {
      const active = document.activeElement;
      if (
        (active instanceof HTMLElement || active instanceof SVGElement) &&
        contentRef.current?.contains(active)
      ) {
        active.blur();
      }
    }
  }, [popped, closing, contentRef]);
  return (
    <motion.fieldset
      animate={
        closing && fold
          ? {
              padding: 0,
              rowGap: `${NODE_SECTION_GAP_PX * fold.scale}px`,
            }
          : {
              padding: popped ? NODE_BODY_PAD_X_PX : 0,
              rowGap: `${NODE_SECTION_GAP_PX}px`,
            }
      }
      aria-label="Source image editor"
      className={cn(
        "nodrag nopan @container/source flex w-full min-w-0 flex-col gap-3.5",
        (popped || closing) && "nowheel h-full p-4",
        !closing && "gap-3.5!",
        popped && "p-4!",
        !(popped || closing) && "p-0!",
        narrow &&
          !closing &&
          header == null &&
          "[&_[data-toolbar]>div]:min-h-7 [&_[data-toolbar]]:h-auto [&_[data-toolbar]]:flex-col [&_[data-toolbar]]:items-stretch [&_[data-toolbar]]:gap-3.5"
      )}
      data-slot="replace-source-panel"
      inert={closing}
      initial={false}
      onKeyDown={(event) => {
        if (!popped || event.defaultPrevented) {
          return;
        }
        if (event.key === KEY_ESCAPE) {
          event.preventDefault();
          event.stopPropagation();
          if (!onEscape?.()) {
            onClose();
          }
        } else if (
          REGION_DELETE_KEYS.includes(event.key) ||
          REGION_KEY_MOVES.some((move) => move.key === event.key)
        ) {
          event.stopPropagation();
        }
      }}
      ref={contentRef}
      transition={instantIfReduced(POP_CLOSE_TRANSITION, reduced || !closing)}
    >
      {header != null ? (
        <motion.div
          animate={
            closing && fold
              ? { width: fold.width, zoom: fold.scale }
              : { width: "100%", zoom: 1 }
          }
          className={cn("origin-top-left", !closing && "w-full!")}
          initial={false}
          transition={instantIfReduced(
            POP_CLOSE_TRANSITION,
            reduced || !closing
          )}
        >
          <div
            className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2"
            data-source-header
          >
            <div className="contents">{header}</div>
            <AnimatePresence initial={false}>
              {source ? (
                <motion.span
                  {...MOTION_PATTERNS.popover}
                  className="col-start-2 row-start-1 inline-flex shrink-0"
                  initial={reduced ? false : MOTION_PATTERNS.popover.initial}
                  key="expand-source"
                >
                  <Button
                    aria-label={
                      popped ? "Collapse source image" : "Expand source image"
                    }
                    className="nodrag nopan @max-[400px]/source:w-7 @max-[400px]/source:px-0"
                    leftIcon={popped ? Minimize2 : Maximize2}
                    onClick={onToggle}
                    onMouseDown={(event) => event.preventDefault()}
                    size="xs"
                    title={
                      popped ? "Collapse source image" : "Expand source image"
                    }
                    variant="glass"
                  >
                    <span className="@max-[400px]/source:sr-only">
                      {popped ? "Collapse" : "Expand"}
                    </span>
                  </Button>
                </motion.span>
              ) : null}
            </AnimatePresence>
          </div>
        </motion.div>
      ) : null}
      <motion.div
        animate={{ zoom: closing && fold ? fold.scale : 1 }}
        className={cn("relative", popped && "flex min-h-0 flex-1 flex-col")}
        data-replace-source-stage
        initial={false}
        transition={instantIfReduced(POP_CLOSE_TRANSITION, reduced || !closing)}
      >
        {children}
        <AnimatePresence initial={false}>
          {source && header == null ? (
            <motion.span
              {...MOTION_PATTERNS.popover}
              className="absolute top-1 right-1 z-10 inline-flex"
              initial={reduced ? false : MOTION_PATTERNS.popover.initial}
              key="expand-source"
            >
              <IconButton
                className="nodrag nopan"
                icon={popped ? Minimize2 : Maximize2}
                label={popped ? "Collapse source image" : "Expand source image"}
                onClick={onToggle}
                onMouseDown={(event) => event.preventDefault()}
                size="xs"
                title={popped ? "Collapse source image" : "Expand source image"}
                variant="glass"
              />
            </motion.span>
          ) : null}
        </AnimatePresence>
      </motion.div>
      <motion.div
        animate={
          closing && fold
            ? {
                width: fold.width,
                height: NODE_SHELL_CONTROL_PX * fold.scale,
                scale: fold.scale,
              }
            : { width: "100%", height: "auto", scale: 1 }
        }
        className={cn(
          "origin-top-left",
          !closing && "transform-none! h-auto! w-full!"
        )}
        initial={false}
        transition={instantIfReduced(POP_CLOSE_TRANSITION, reduced || !closing)}
      >
        <div data-source-toolbar>{toolbar}</div>
      </motion.div>
    </motion.fieldset>
  );
}

/** One mounted source editor moves between the node and the shared inline pop. */
export function ReplaceSourcePanel({
  source,
  children,
  header,
  toolbar,
  onCancel,
  dimensions,
  available,
  onEscape,
  onExpandedChange,
}: {
  source: ReplaceSourceImage | null;
  children: (
    onCancel: () => void,
    expanded: boolean,
    imageWidth?: number
  ) => ReactNode;
  header?: ReactNode;
  toolbar: (closing: boolean, expanded: boolean) => ReactNode;
  onCancel: () => void;
  dimensions?: { width: number; height: number };
  available?: boolean;
  onEscape?: () => boolean;
  onExpandedChange?: (expanded: boolean) => void;
}) {
  const enabled = available ?? Boolean(source);
  const aspect = dimensions ?? source;
  const pop = useRef<InlineExpandHandle>(null);
  const content = useRef<HTMLFieldSetElement>(null);
  const home = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef(false);
  const [size, setSize] = useState<{ w: number; h: number }>();
  const [fold, setFold] = useState<SourceFold | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [chromeHeight, setChromeHeight] = useState(0);
  const width = aspect?.width;
  const height = aspect?.height;
  useLayoutEffect(() => {
    const root = content.current;
    if (!(expanded && root && width && height)) {
      return;
    }
    const toolbar = root.querySelector<HTMLElement>("[data-source-toolbar]");
    const sourceHeader = root.querySelector<HTMLElement>(
      "[data-source-header]"
    );
    if (!toolbar) {
      return;
    }
    let selectionDock: HTMLElement | null = null;
    const resize = () => {
      const dock = root.querySelector<HTMLElement>("[data-selection-dock]");
      if (selectionDock !== dock) {
        if (selectionDock) {
          observer.unobserve(selectionDock);
        }
        if (dock) {
          observer.observe(dock);
        }
        selectionDock = dock;
      }
      const gap = Number.parseFloat(getComputedStyle(root).rowGap) || 0;
      let chrome = NODE_BODY_PAD_X_PX * 2 + 2 + toolbar.offsetHeight + gap;
      if (sourceHeader) {
        chrome += sourceHeader.offsetHeight + gap;
      }
      chrome += selectionDock?.offsetHeight ?? 0;
      const comparison = root.querySelector<HTMLElement>(
        '[data-slot="image-comparison"]'
      );
      if (comparison) {
        const controls = comparison.querySelector<HTMLElement>(
          '[data-slot="image-comparison-controls"]'
        );
        const status = comparison.querySelector("output");
        chrome +=
          (controls?.offsetHeight ?? 0) +
          (status?.clientHeight ?? 0) +
          (Number.parseFloat(getComputedStyle(comparison).rowGap) || 0) +
          (controls?.parentElement
            ? Number.parseFloat(
                getComputedStyle(controls.parentElement).rowGap
              ) || 0
            : 0);
      }
      const next = replaceSourcePopSize(
        { width, height },
        { w: window.innerWidth, h: window.innerHeight },
        chrome
      );
      setChromeHeight(chrome);
      setSize((previous) =>
        previous?.w === next.w && previous.h === next.h ? previous : next
      );
    };
    const observer = new ResizeObserver(resize);
    resize();
    observer.observe(toolbar);
    if (sourceHeader) {
      observer.observe(sourceHeader);
    }
    const mutations = new MutationObserver(resize);
    mutations.observe(root, { childList: true, subtree: true });
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      mutations.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [expanded, width, height, dimensions !== undefined, header != null]);
  useEffect(() => {
    if (!enabled) {
      pop.current?.close();
    }
  }, [enabled]);
  const close = () => {
    restoreFocus.current = true;
    // Keep Delete/arrows off the canvas while the held editor is inert and folding.
    home.current?.focus({ preventScroll: true });
    pop.current?.close();
  };
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: this temporary focus boundary contains canvas shortcuts while the source folds back.
    // biome-ignore lint/a11y/noStaticElementInteractions: the boundary is only programmatically focused during collapse, not an additional control.
    <div
      className="outline-none"
      onKeyDown={(event) => {
        if (
          REGION_DELETE_KEYS.includes(event.key) ||
          REGION_KEY_MOVES.some((move) => move.key === event.key) ||
          (event.target === event.currentTarget && event.key === KEY_ESCAPE)
        ) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      ref={home}
      tabIndex={-1}
    >
      <InlineExpand
        className="overflow-visible"
        disabled={!enabled}
        handle={pop}
        holdOnClose
        manual
        onCollapse={() => {
          setExpanded(false);
          const slot = home.current;
          if (slot && slot.offsetWidth > 0) {
            setFold({
              scale: slot.getBoundingClientRect().width / slot.offsetWidth,
              width: slot.offsetWidth,
            });
          }
        }}
        onCollapseEnd={() => {
          onExpandedChange?.(false);
          const active = document.activeElement;
          if (
            restoreFocus.current &&
            (active === document.body ||
              (active instanceof Element && home.current?.contains(active)))
          ) {
            const scene = content.current?.querySelector(
              'svg[role="application"], [data-slot="image-comparison"] button[aria-pressed="true"]:not(:disabled)'
            );
            if (scene instanceof SVGElement || scene instanceof HTMLElement) {
              scene.focus({ preventScroll: true });
            }
          }
          restoreFocus.current = false;
          setFold(null);
        }}
        popSize={size}
      >
        {({ popped, closing, targetSize }) => (
          <SourceSurface
            closing={closing}
            contentRef={content}
            fold={fold}
            header={header}
            narrow={
              (popped || closing) &&
              targetSize.w < REPLACE_SOURCE_POP_STACK_WIDTH_PX
            }
            onClose={close}
            onEscape={onEscape}
            onToggle={() => {
              if (popped) {
                close();
              } else if (aspect) {
                restoreFocus.current = false;
                setFold(null);
                setSize(
                  replaceSourcePopSize(aspect, {
                    w: window.innerWidth,
                    h: window.innerHeight,
                  })
                );
                pop.current?.open();
                setExpanded(true);
                onExpandedChange?.(true);
              }
            }}
            popped={popped}
            source={enabled}
            toolbar={toolbar(closing, expanded)}
          >
            {children(
              popped ? close : onCancel,
              popped,
              popped && width && height
                ? Math.min(
                    targetSize.w - NODE_BODY_PAD_X_PX * 2 - 2,
                    (Math.max(1, targetSize.h - chromeHeight) * width) / height
                  )
                : undefined
            )}
          </SourceSurface>
        )}
      </InlineExpand>
    </div>
  );
}
