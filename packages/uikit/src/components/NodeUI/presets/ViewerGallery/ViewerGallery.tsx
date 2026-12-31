import * as React from "react";
import { cn } from "@/utils/cn";
import { VersionCheck } from "../ViewerCarousel/VersionCheck";
import type { ViewerCollectionSlide } from "../ViewerCarousel/ViewerCarousel.types";
import type { ViewerGalleryProps } from "./ViewerGallery.types";

/** Preload band around the strip, shared by the observer and the direct ask. */
const PRELOAD_MARGIN_PX = 128;

// Everything seated inside a tile carries the tile's radius minus its 1px
// border. Matching the border's radius exactly leaves a dark crescent in each
// corner: the inner curve starts 1px in, so it turns too tight for the frame.
function TileBody({ slide }: { slide: ViewerCollectionSlide }) {
  // The preview is checked before status: it loads on its own channel and must
  // not wait for the pane's payload.
  if (slide.thumbSrc !== undefined) {
    return (
      // biome-ignore lint/correctness/useImageSize: Generated content dimensions are unknown until decoded.
      <img
        alt={`Output ${slide.versionNumber ?? slide.ordinal}`}
        className="max-h-full max-w-full rounded-[calc(var(--radius-field)-1px)] object-contain"
        src={slide.thumbSrc}
      />
    );
  }
  // Keyed on the preview channel, never on `status`: `status` reports the
  // track's payload, which the strip does not load. Pulsing on it left every
  // tile shimmering for as long as its payload went unrequested — which is
  // forever for anything outside the track's render window.
  if (slide.thumbPending === true) {
    return (
      <span className="size-full animate-pulse rounded-[calc(var(--radius-field)-1px)] bg-glass-inset-bg/40" />
    );
  }
  if (slide.status === "missing") {
    return (
      <span className="px-1 text-center text-meta text-muted-foreground">
        Unavailable
      </span>
    );
  }
  return (
    <span className="size-full rounded-[calc(var(--radius-field)-1px)] bg-glass-inset-bg/40" />
  );
}

/**
 * The carousel's index: a horizontally scrolling row of thumbnails. Native
 * scroller rather than a second Embla instance, so trackpad and momentum
 * scrolling work without a wheel plugin.
 */
export function ViewerGallery({
  slides,
  currentKey,
  onSelect,
  onSelectVersion,
  selectingVersion = false,
  onRequestThumbs,
  className,
}: ViewerGalleryProps) {
  const listRef = React.useRef<HTMLUListElement | null>(null);
  const requestRef = React.useRef(onRequestThumbs);
  requestRef.current = onRequestThumbs;
  const observerRef = React.useRef<IntersectionObserver | null>(null);
  const observedRef = React.useRef(new Map<string, Element>());

  // One observer for the strip's lifetime. It used to be rebuilt whenever
  // `slides` changed identity — which is on every payload arrival, every
  // preview arrival and every unrelated upstream edit — and `disconnect()`
  // drops the initial notification the browser had queued but not yet
  // delivered. That notification is the only thing that ever asks for a
  // preview, so a burst of updates starved the strip: tiles kept their
  // "no preview yet" state and their pulse restarted on every rebuild.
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
          requestRef.current?.(keys);
        }
      },
      { root: list, rootMargin: `${PRELOAD_MARGIN_PX}px` }
    );
    observerRef.current = observer;
    return () => {
      observer.disconnect();
      observerRef.current = null;
      observedRef.current.clear();
    };
  }, []);

  // Key sequence, not slide identity: only added and removed tiles change what
  // has to be observed.
  const keySequence = slides.map((slide) => slide.key).join("|");
  React.useEffect(() => {
    const observer = observerRef.current;
    const list = listRef.current;
    if (!(observer && list)) {
      return;
    }
    const observed = observedRef.current;
    const present = new Set<string>();
    for (const tile of list.querySelectorAll("[data-slide-key]")) {
      const key = tile.getAttribute("data-slide-key");
      if (key === null) {
        continue;
      }
      present.add(key);
      if (observed.get(key) === tile) {
        continue;
      }
      observer.observe(tile);
      observed.set(key, tile);
    }
    for (const [key, tile] of observed) {
      if (!present.has(key)) {
        observer.unobserve(tile);
        observed.delete(key);
      }
    }
  }, [keySequence]);

  // The observer reports a target only when its intersection *changes*, and it
  // is not a reliable second source once a target has been reported: a run
  // commits into the tile it streamed in — same key, same element, nothing to
  // notify about — so a preview declined mid-run is never asked for again and
  // the tile pulses forever. The visible tiles are therefore asked for
  // directly whenever the strip's contents change; the observer is left to
  // cover scrolling.
  React.useEffect(() => {
    const list = listRef.current;
    if (!list) {
      return;
    }
    const bounds = list.getBoundingClientRect();
    const keys: string[] = [];
    for (const tile of list.querySelectorAll("[data-slide-key]")) {
      const key = tile.getAttribute("data-slide-key");
      if (key === null) {
        continue;
      }
      const rect = tile.getBoundingClientRect();
      if (
        rect.right >= bounds.left - PRELOAD_MARGIN_PX &&
        rect.left <= bounds.right + PRELOAD_MARGIN_PX
      ) {
        keys.push(key);
      }
    }
    if (keys.length > 0) {
      requestRef.current?.(keys);
    }
  }, [keySequence]);

  React.useEffect(() => {
    listRef.current
      ?.querySelector(`[data-slide-key="${currentKey}"]`)
      ?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [currentKey]);

  return (
    <ul
      // Fixed height so the tiles keep their size, capped as a share of the
      // carousel so a short node still shows the track: below the cap the
      // strip shrinks and the square tiles shrink with it, instead of the
      // strip keeping its full height and being clipped by the node's edge.
      // The floor keeps the tiles legible at the node's minimum height, where
      // the cap alone would shrink them to a few pixels.
      // No horizontal padding of its own: the strip inherits the body's 16px
      // shell inset, so the corner tile sits the same distance from the card's
      // left edge as from its bottom edge. Its own `px-2` used to stack on top
      // of that inset and push the corner out to 24px against 16px vertically.
      // The 3px p/-m pair is the one exception: it gives the active tile's
      // halo room inside the scroll box without moving the corner, since the
      // negative margin cancels the padding on both axes. The strip owns no
      // other padding — the body region carries the full 16px bottom inset.
      className={cn(
        "nowheel -m-[3px] flex h-27 max-h-[45%] min-h-13 shrink-0 snap-x gap-2 overflow-x-auto p-[3px]",
        className
      )}
      ref={listRef}
    >
      {slides.map((slide) => (
        // Relative, so the version check sits on the tile's corner as a
        // sibling of the tile's button; the group reveals it on hover.
        <li className="group/version relative h-full" key={slide.key}>
          <button
            aria-current={slide.key === currentKey ? "true" : undefined}
            // Active tile: hairline border plus a soft halo *outside* the
            // box. The old `ring-inset` ate 3px off every edge of the preview
            // and read as a muddy second border.
            className={cn(
              "relative flex aspect-square h-full w-auto shrink-0 snap-center items-center justify-center rounded-field border bg-glass-inset-bg/60",
              slide.key === currentKey
                ? "border-ring ring-3 ring-ring/20"
                : "border-input/80"
            )}
            data-slide-key={slide.key}
            onClick={() => onSelect?.(slide.key)}
            title={slide.tooltip ?? slide.hoverTitle}
            type="button"
          >
            <TileBody slide={slide} />
            <span className="absolute top-1 left-1 rounded-field bg-glass-bg/92 px-1.5 font-mono text-meta text-muted-foreground">
              {slide.versionNumber ?? slide.ordinal}
            </span>
          </button>
          <VersionCheck
            className="absolute right-1 bottom-1"
            onSelectVersion={onSelectVersion}
            selectingVersion={selectingVersion}
            slide={slide}
            viewed={slide.key === currentKey}
          />
        </li>
      ))}
    </ul>
  );
}
