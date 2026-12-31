import { AnimatePresence, motion } from "motion/react";
import * as React from "react";
import { ExpandBlock } from "@/components/ExpandBlock";
import { ViewerPreviewContext } from "@/components/NodeUI/presets/ViewerNode/ViewerPreviewContext";
import { ChevronLeft, ChevronRight } from "@/icons";
import { MOTION_PATTERNS, useMotionReduced } from "@/motion";
import { cn } from "@/utils/cn";
import { ViewerGallery } from "../ViewerGallery";
import { ViewerDensityContext } from "../ViewerNode/ViewerDensityContext";
import { NotPassedBadge } from "./NotPassedBadge";
import { resolveCurrentKey } from "./resolveCurrentKey";
import { useViewerCarousel } from "./useViewerCarousel/useViewerCarousel";
import type { ViewerCollectionSlide } from "./ViewerCarousel.types";

export type ViewerCarouselNavigation = {
  prev: () => void;
  next: () => void;
};

export type ViewerCarouselProps = {
  slides: readonly ViewerCollectionSlide[];
  currentKey: string | null;
  onCurrentKeyChange?: (key: string) => void;
  onRequestPayloads?: (keys: readonly string[]) => void;
  onRequestThumbs?: (keys: readonly string[]) => void;
  renderSlide: (slide: ViewerCollectionSlide) => React.ReactNode;
  /** Makes a version the source's current one; offered on the viewed tile. */
  onSelectVersion?: (key: string) => void;
  /** A selection is being saved; the offer stays visible but disabled. */
  selectingVersion?: boolean;
  holdCurrent?: boolean;
  /** Over the stage: the slide on show is not what the node passes on. */
  notice?: string;
  /** Comparison has controls at the top of the stage; keep the notice in its own row. */
  noticeAbove?: boolean;
  className?: string;
  navigationRef?: React.RefObject<ViewerCarouselNavigation | null>;
};

function SlideBody({
  slide,
  rendered,
  renderSlide,
}: {
  slide: ViewerCollectionSlide;
  rendered: boolean;
  renderSlide: (slide: ViewerCollectionSlide) => React.ReactNode;
}) {
  if (!rendered) {
    return <div className="size-full" />;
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

export function ViewerCarousel({
  slides,
  currentKey,
  onCurrentKeyChange,
  onRequestPayloads,
  onRequestThumbs,
  renderSlide,
  onSelectVersion,
  selectingVersion,
  holdCurrent,
  notice,
  noticeAbove = false,
  className,
  navigationRef,
}: ViewerCarouselProps) {
  const reduced = useMotionReduced();
  const activeKey = resolveCurrentKey(slides, currentKey);
  // Embla keeps neighboring slides mounted. Leaving a video must pause it
  // without resetting its position or affecting another Viewer.
  const activeSlide = React.useCallback((element: HTMLDivElement | null) => {
    if (!element) {
      return;
    }
    return () => {
      for (const video of element.querySelectorAll("video")) {
        if (!video.paused) {
          video.pause();
        }
      }
    };
  }, []);
  const fullBleed = React.useContext(ViewerPreviewContext);
  // Center the arrows and version notice together, clear of the top row
  // and the video controls even at the smallest gallery height.
  const arrowClass = cn(
    "absolute -translate-y-1/2 rounded-full bg-glass-bg/92 p-1 text-muted-foreground disabled:opacity-40",
    fullBleed
      ? "top-[max(50%,5rem)] bg-node-surface-opaque/95 text-foreground"
      : "top-1/2"
  );
  const { trackRef, canPrev, canNext, renderedKeys, prev, next, goTo } =
    useViewerCarousel({
      slides,
      currentKey,
      holdCurrent,
      onCurrentKeyChange,
      onRequestPayloads,
    });
  const visibleKeys =
    currentKey !== null && !renderedKeys.includes(currentKey)
      ? [currentKey]
      : renderedKeys;

  if (navigationRef !== undefined) {
    navigationRef.current = { prev, next };
  }

  return (
    <div
      // The two rows sit on the card's own 16px rhythm, the same inset the
      // body region carries around them.
      className={cn("flex min-h-0 flex-1 flex-col gap-4", className)}
    >
      <AnimatePresence initial={false}>
        {noticeAbove && notice ? (
          <ExpandBlock key="comparison-notice">
            <NotPassedBadge>{notice}</NotPassedBadge>
          </ExpandBlock>
        ) : null}
      </AnimatePresence>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: handles arrow keys bubbling from the track and chevrons. */}
      <section
        aria-label="Output carousel"
        // `basis-96` rather than a bare `flex-1`: the node card only has a
        // height once it has been resized, and a pane sized at 100% of an
        // auto-height card resolves against nothing — the media then lays out
        // at its natural size and spills over the index strip. A length basis
        // gives the pane a height in both cases: it grows or shrinks to the
        // card when the card has one, and otherwise the card grows to it.
        className={cn("relative min-h-0 flex-1 basis-96", fullBleed && "-mx-4")}
        onKeyDown={(event) => {
          if (event.target instanceof HTMLVideoElement) {
            return;
          }
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
            return;
          }
          event.stopPropagation();
          event.preventDefault();
          if (event.key === "ArrowLeft") {
            prev();
          } else {
            next();
          }
        }}
      >
        <div
          className="nodrag nowheel absolute inset-0 overflow-hidden"
          data-testid="viewer-carousel-track"
          ref={trackRef}
        >
          {/* The track is a fixed-height pane that clips: media scales to it
              rather than to the standalone cap it would use in a scrolling
              body. */}
          <ViewerDensityContext.Provider value="fit">
            <div className="flex h-full">
              {slides.map((slide) => (
                <div
                  className="flex min-h-0 min-w-0 flex-[0_0_100%] items-center justify-center"
                  inert={slide.key !== activeKey}
                  key={slide.key}
                  ref={slide.key === activeKey ? activeSlide : undefined}
                >
                  <SlideBody
                    rendered={visibleKeys.includes(slide.key)}
                    renderSlide={renderSlide}
                    slide={slide}
                  />
                </div>
              ))}
            </div>
          </ViewerDensityContext.Provider>
        </div>
        <button
          aria-label="Previous output"
          className={cn(arrowClass, "left-1")}
          disabled={!canPrev}
          onClick={prev}
          type="button"
        >
          <ChevronLeft className="size-4" />
        </button>
        <button
          aria-label="Next output"
          className={cn(arrowClass, "right-1")}
          disabled={!canNext}
          onClick={next}
          type="button"
        >
          <ChevronRight className="size-4" />
        </button>
        {/* The notice floats so changing versions never moves the picture. */}
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 flex justify-center",
            fullBleed ? "top-[max(50%,5rem)] -translate-y-1/2 px-8" : "top-2"
          )}
        >
          <AnimatePresence initial={false}>
            {notice && !noticeAbove ? (
              <motion.div
                {...MOTION_PATTERNS.popover}
                initial={reduced ? false : MOTION_PATTERNS.popover.initial}
                key="not-passed"
              >
                <NotPassedBadge>{notice}</NotPassedBadge>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </section>
      {/* Let the strip yield space to the overlaid controls on short cards. */}
      <ViewerGallery
        className={
          fullBleed ? "max-h-[min(45%,calc(100%-10.5rem))]" : undefined
        }
        currentKey={currentKey}
        onRequestThumbs={onRequestThumbs}
        onSelect={goTo}
        onSelectVersion={onSelectVersion}
        selectingVersion={selectingVersion}
        slides={slides}
      />
    </div>
  );
}
