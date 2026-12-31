import useEmblaCarousel from "embla-carousel-react";
import * as React from "react";
import { useMotionReduced } from "@/motion";
import { nextIndexOnCollectionChange } from "../nextIndexOnCollectionChange";
import { resolveCurrentKey } from "../resolveCurrentKey";
import { slideWindow } from "../slideWindow";
import type { ViewerCollectionSlide } from "../ViewerCarousel.types";

type Args = {
  slides: readonly ViewerCollectionSlide[];
  currentKey: string | null;
  onCurrentKeyChange?: (key: string) => void;
  onRequestPayloads?: (keys: readonly string[]) => void;
  holdCurrent?: boolean;
};

/**
 * Owns the Embla instance. Embla is the source of truth for position while
 * mounted; `currentKey` is written from its `select` event and only ever read
 * back on mount, on an explicit goTo, or when the key sequence changes.
 */
export function useViewerCarousel({
  slides,
  currentKey,
  onCurrentKeyChange,
  onRequestPayloads,
  holdCurrent = false,
}: Args) {
  // Mount-time seed only, frozen afterwards. embla-carousel-react diffs the
  // options object on every render and re-inits whenever a field changed, so a
  // `startIndex` recomputed from `slides` gave Embla a second, uncoordinated
  // re-init racing the collection effect below — each scrolling to its own idea
  // of the right slide.
  const startIndexRef = React.useRef(
    Math.max(
      0,
      slides.findIndex(
        (slide) => slide.key === resolveCurrentKey(slides, currentKey)
      )
    )
  );
  const [trackRef, api] = useEmblaCarousel({
    loop: false,
    startIndex: startIndexRef.current,
  });
  const [viewport, setViewport] = React.useState<HTMLElement | null>(null);
  const [canPrev, setCanPrev] = React.useState(false);
  const [canNext, setCanNext] = React.useState(false);
  const [inView, setInView] = React.useState<readonly number[]>([]);

  const slidesRef = React.useRef(slides);
  const changeRef = React.useRef(onCurrentKeyChange);
  const reportedKeyRef = React.useRef(currentKey);
  changeRef.current = onCurrentKeyChange;

  const reportCurrentKey = React.useCallback((key: string) => {
    if (reportedKeyRef.current === key) {
      return;
    }
    reportedKeyRef.current = key;
    changeRef.current?.(key);
  }, []);

  const setTrackRef = React.useCallback(
    (element: HTMLElement | null) => {
      trackRef(element);
      setViewport(element);
    },
    [trackRef]
  );

  React.useEffect(() => {
    if (!api) {
      return;
    }
    const sync = () => {
      setCanPrev(api.canScrollPrev());
      setCanNext(api.canScrollNext());
      setInView(api.slidesInView());
      const key = slidesRef.current[api.selectedScrollSnap()]?.key;
      if (key !== undefined) {
        reportCurrentKey(key);
      }
    };
    api.on("select", sync).on("reInit", sync).on("slidesInView", sync);
    sync();
    return () => {
      api.off("select", sync).off("reInit", sync).off("slidesInView", sync);
    };
  }, [api, reportCurrentKey]);

  // Key sequence, not slide identity. Payload and preview arrivals republish
  // `slides` while a gallery loads; re-measuring on those would jump the track.
  const keySequence = slides.map((slide) => slide.key).join("|");
  React.useEffect(() => {
    const previous = slidesRef.current;
    slidesRef.current = slides;
    if (!api) {
      return;
    }
    const index = nextIndexOnCollectionChange(previous, slides, currentKey, {
      holdCurrent,
    });
    api.reInit({ startIndex: index });
    api.scrollTo(index, true);
  }, [api, holdCurrent, keySequence]);

  // Snap points depend on the node width. Preserve the selected position on resize.
  React.useEffect(() => {
    if (!(api && viewport) || typeof ResizeObserver === "undefined") {
      return;
    }
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        api.reInit({ startIndex: api.selectedScrollSnap() });
      });
    });
    observer.observe(viewport);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [api, viewport]);

  const renderedIndices = slideWindow(inView, slides.length);
  const renderedKeys = renderedIndices
    .map((index) => slides[index]?.key)
    .filter((key): key is string => key !== undefined);

  const requestRef = React.useRef(onRequestPayloads);
  requestRef.current = onRequestPayloads;
  const renderedSignature = renderedKeys.join("|");
  React.useEffect(() => {
    if (renderedKeys.length > 0) {
      requestRef.current?.(renderedKeys);
    }
  }, [renderedSignature]);

  // Embla animates its own scroll, outside `MotionConfig`: under reduce
  // motion every scroll the app asks for jumps (Embla's `jump` argument).
  const reduced = useMotionReduced();
  const goTo = React.useCallback(
    (key: string) => {
      const index = slidesRef.current.findIndex((slide) => slide.key === key);
      if (index === -1) {
        return;
      }
      if (api) {
        api.scrollTo(index, reduced);
      }
      reportCurrentKey(key);
    },
    [api, reduced, reportCurrentKey]
  );

  return {
    trackRef: setTrackRef,
    canPrev,
    canNext,
    renderedKeys,
    prev: React.useCallback(() => api?.scrollPrev(reduced), [api, reduced]),
    next: React.useCallback(() => api?.scrollNext(reduced), [api, reduced]),
    goTo,
  };
}
