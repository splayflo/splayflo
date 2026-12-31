import { AnimatePresence } from "motion/react";
import * as React from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { PanelLeftClose, PanelLeftOpen } from "@/icons";
import { cn } from "@/utils/cn";
import { NotPassedBadge } from "../ViewerCarousel/NotPassedBadge";
import { VersionCheck } from "../ViewerCarousel/VersionCheck";
import type { ViewerCollectionSlide } from "../ViewerCarousel/ViewerCarousel.types";
import { VIEWER_READING_MEASURE } from "../ViewerNode/constants";
import { resolveViewerRenderer } from "../ViewerNode/renderers/registry";
import { useViewerDensity } from "../ViewerNode/ViewerDensityContext";
import type { ViewerTabsProps } from "./ViewerTabs.types";

/** The heading is consulted before status: a tab's label loads on the thumb
 *  channel and must not wait for the pane's payload. */
function TabLabel({ slide }: { slide: ViewerCollectionSlide }) {
  if (slide.heading !== undefined) {
    return (
      <span className="line-clamp-2 text-left text-xs leading-snug">
        {slide.heading}
      </span>
    );
  }
  if (slide.status === "ready") {
    return (
      <span className="line-clamp-2 text-left text-meta text-muted-foreground leading-snug">
        {slide.hoverTitle}
      </span>
    );
  }
  if (slide.status === "missing") {
    return (
      <span className="text-left text-meta text-muted-foreground">
        Unavailable
      </span>
    );
  }
  if (slide.status === "failed") {
    return (
      <span className="text-left text-meta text-muted-foreground">Failed</span>
    );
  }
  if (slide.status === "aborted") {
    return (
      <span className="text-left text-meta text-muted-foreground">Stopped</span>
    );
  }
  return (
    <span className="h-4 w-full animate-pulse rounded-field bg-glass-inset-bg/40" />
  );
}

/** The pane gates on status, because it is showing the payload itself. */
function PaneBody({
  slide,
  renderSlide,
}: {
  slide: ViewerCollectionSlide | undefined;
  renderSlide: (slide: ViewerCollectionSlide) => React.ReactNode;
}) {
  if (!slide) {
    return null;
  }
  if (slide.status === "pending") {
    return (
      <p className="text-muted-foreground text-xs">Loading this output...</p>
    );
  }
  if (slide.status === "missing") {
    return <p className="text-muted-foreground text-xs">Asset unavailable.</p>;
  }
  if (slide.status === "failed") {
    return <p className="text-muted-foreground text-xs">Run failed.</p>;
  }
  if (slide.status === "aborted") {
    return <p className="text-muted-foreground text-xs">Run stopped.</p>;
  }
  return <>{renderSlide(slide)}</>;
}

/**
 * The index for collections whose items have no thumbnail: a vertical tab
 * column beside a reading pane. Selection is controlled and swaps the pane
 * directly — there is no track, so no Embla instance.
 */
export function ViewerTabs({
  slides,
  currentKey,
  onCurrentKeyChange,
  onRequestPayloads,
  onRequestThumbs,
  renderSlide,
  onSelectVersion,
  selectingVersion = false,
  notice,
  className,
  navigationRef,
}: ViewerTabsProps) {
  const density = useViewerDensity();
  const isExpanded = density === "expanded";
  const [collapsed, setCollapsed] = React.useState(density === "node");
  const listRef = React.useRef<HTMLUListElement | null>(null);

  const index = Math.max(
    0,
    slides.findIndex((slide) => slide.key === currentKey)
  );
  const currentSlide = slides[index];
  const currentSlideKey = currentSlide?.key;

  const paneFit =
    (currentSlide === undefined
      ? undefined
      : resolveViewerRenderer(currentSlide.datatype)?.fit) ?? "measure";
  const paneMeasure = isExpanded ? VIEWER_READING_MEASURE : "max-w-2xl";

  // Nothing else triggers the first payload — the carousel gets its initial
  // request from Embla's slidesInView, and there is no equivalent here.
  const requestPayloadsRef = React.useRef(onRequestPayloads);
  requestPayloadsRef.current = onRequestPayloads;
  React.useEffect(() => {
    if (currentSlideKey !== undefined) {
      requestPayloadsRef.current?.([currentSlideKey]);
    }
  }, [currentSlideKey]);

  const requestThumbsRef = React.useRef(onRequestThumbs);
  requestThumbsRef.current = onRequestThumbs;
  React.useEffect(() => {
    const list = listRef.current;
    if (!list || typeof IntersectionObserver === "undefined") {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const keys = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target.getAttribute("data-slide-key"))
          .filter((key): key is string => key !== null);
        if (keys.length > 0) {
          requestThumbsRef.current?.(keys);
        }
      },
      { root: list, rootMargin: "128px" }
    );
    for (const tab of list.querySelectorAll("[data-slide-key]")) {
      observer.observe(tab);
    }
    return () => observer.disconnect();
  }, [slides]);

  React.useEffect(() => {
    listRef.current
      ?.querySelector(`[data-slide-key="${currentKey}"]`)
      ?.scrollIntoView({ block: "nearest" });
  }, [currentKey]);

  const goToIndex = (next: number) => {
    const clamped = Math.min(Math.max(next, 0), slides.length - 1);
    const key = slides[clamped]?.key;
    if (key !== undefined && key !== currentSlideKey) {
      onCurrentKeyChange?.(key);
    }
  };

  if (navigationRef !== undefined) {
    navigationRef.current = {
      prev: () => goToIndex(index - 1),
      next: () => goToIndex(index + 1),
    };
  }

  return (
    <div
      // Add 6px to the body's 10px inset to align the sidebar and header.
      className={cn(
        "flex h-full min-h-0 pb-1.5",
        isExpanded ? "gap-6" : "gap-3",
        className
      )}
    >
      <aside
        className={cn(
          "flex min-h-0 shrink-0 flex-col rounded-field border border-glass-inset-border bg-glass-inset-bg/40",
          // Wide enough for a row's number and its version check.
          collapsed && "w-12",
          !collapsed && (isExpanded ? "w-56" : "w-40")
        )}
        data-slot="viewer-tabs-sidebar"
      >
        <div
          className={cn(
            "flex shrink-0 items-center border-glass-inset-border border-b px-1 py-1",
            collapsed ? "justify-center" : "justify-between pl-2"
          )}
        >
          {collapsed ? null : (
            <span className="text-muted-foreground text-section uppercase">
              Versions
            </span>
          )}
          <button
            aria-expanded={!collapsed}
            aria-label={
              collapsed ? "Expand version list" : "Collapse version list"
            }
            className="rounded-field p-1 text-muted-foreground transition-colors hover:bg-glass-inset-bg hover:text-foreground"
            onClick={() => setCollapsed((value) => !value)}
            type="button"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-3.5" />
            ) : (
              <PanelLeftClose className="size-3.5" />
            )}
          </button>
        </div>
        <ul
          aria-label="Output versions"
          aria-orientation="vertical"
          className="nodrag nowheel min-h-0 flex-1 space-y-0.5 overflow-y-auto p-1"
          onKeyDown={(event) => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") {
              return;
            }
            event.stopPropagation();
            event.preventDefault();
            goToIndex(event.key === "ArrowUp" ? index - 1 : index + 1);
          }}
          ref={listRef}
          // biome-ignore lint/a11y/noNoninteractiveElementToInteractiveRole: the ARIA tabs pattern is the point of the component.
          role="tablist"
        >
          {slides.map((slide) => (
            // Relative, so the version check sits on the row as a sibling of
            // the tab's button; the group reveals it on hover.
            <li
              className="group/version relative"
              key={slide.key}
              role="presentation"
            >
              <button
                aria-label={
                  slide.takePosition === undefined
                    ? undefined
                    : `Take ${slide.takePosition}${slide.versionNumber === undefined ? "" : ` · v${slide.versionNumber}`}`
                }
                aria-selected={slide.key === currentSlideKey}
                className={cn(
                  "flex w-full items-start gap-2 rounded-field py-1 pl-1.5 transition-colors",
                  // The right edge is kept clear for the version check.
                  collapsed ? "pr-5" : "pr-6",
                  slide.key === currentSlideKey
                    ? "bg-glass-inset-bg text-foreground ring-1 ring-ring/60 ring-inset"
                    : "hover:bg-glass-inset-bg/60"
                )}
                data-slide-key={slide.key}
                onClick={() => onCurrentKeyChange?.(slide.key)}
                role="tab"
                title={slide.tooltip ?? slide.hoverTitle}
                type="button"
              >
                <span
                  className={cn(
                    "shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums",
                    collapsed || "w-4 pt-px text-right"
                  )}
                >
                  {collapsed && slide.takePosition !== undefined
                    ? `T${slide.takePosition}`
                    : (slide.versionNumber ?? slide.ordinal)}
                </span>
                {collapsed ? null : <TabLabel slide={slide} />}
              </button>
              <VersionCheck
                className="absolute top-0.5 right-0.5"
                onSelectVersion={onSelectVersion}
                selectingVersion={selectingVersion}
                slide={slide}
                viewed={slide.key === currentSlideKey}
              />
            </li>
          ))}
        </ul>
      </aside>
      <div
        className="nodrag nowheel min-h-0 min-w-0 flex-1 overflow-y-auto"
        data-slot="viewer-tabs-pane"
        role="tabpanel"
      >
        {/* Above the text rather than over it: a text pane has no empty
            corner to float in. */}
        <AnimatePresence initial={false}>
          {notice ? (
            <ExpandBlock key="not-passed">
              <div className="flex justify-center pb-2">
                <NotPassedBadge>{notice}</NotPassedBadge>
              </div>
            </ExpandBlock>
          ) : null}
        </AnimatePresence>
        {/* Keep the preview borderless. The pane sets the reading width
            and the surrounding region supplies the inset. */}
        <div
          className={cn(
            "mx-auto w-full min-w-0",
            paneFit === "measure" && paneMeasure
          )}
        >
          <PaneBody renderSlide={renderSlide} slide={currentSlide} />
        </div>
      </div>
    </div>
  );
}
