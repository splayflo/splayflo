import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/Button";
import { cn } from "@/utils/cn";
import type { ImageComparisonProps } from "./types";

type Pair = Pick<
  ImageComparisonProps,
  "pairKey" | "before" | "after" | "afterLabel"
>;

export function ImageComparison({
  pairKey,
  before,
  after,
  afterLabel,
  selectedSide,
  onSideChange,
  onPairReady,
  pending = false,
  className,
  fit = false,
}: ImageComparisonProps) {
  const root = useRef<HTMLFieldSetElement>(null);
  const beforeButton = useRef<HTMLButtonElement>(null);
  const afterButton = useRef<HTMLButtonElement>(null);
  const hoveredScope = useRef<Element | null>(null);
  const [frameWidth, setFrameWidth] = useState<number | null>(null);
  const pair = { pairKey, before, after, afterLabel };
  const identity = JSON.stringify(pair);
  const [request, setRequest] = useState({ identity, pair });
  if (request.identity !== identity) {
    setRequest({ identity, pair });
  }
  const [shown, setShown] = useState<Pair>(pair);
  const [seenKey, setSeenKey] = useState(pairKey);
  const [ready, setReady] = useState<ReadonlySet<string>>(new Set());
  const [failed, setFailed] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    if (seenKey !== shown.pairKey) {
      setSeenKey(shown.pairKey);
      onSideChange("after");
    }
  }, [shown.pairKey, seenKey, onSideChange]);
  useEffect(() => {
    const image = request.pair.after;
    if (
      image.status === "missing" ||
      (image.status === "available" &&
        (ready.has(image.src) || failed.has(image.src)))
    ) {
      setShown(request.pair);
    }
  }, [request, ready, failed]);
  useEffect(() => {
    if (
      shown === request.pair &&
      (shown.after.status === "missing" ||
        (shown.after.status === "available" &&
          (ready.has(shown.after.src) || failed.has(shown.after.src))))
    ) {
      onPairReady?.(shown.pairKey);
    }
  }, [shown, request, ready, failed, onPairReady]);
  useEffect(() => {
    const current = new Set(
      [shown.before, shown.after, request.pair.before, request.pair.after]
        .filter((image) => image?.status === "available")
        .map((image) => image.src)
    );
    for (const update of [setReady, setFailed]) {
      update((previous) => {
        const next = new Set([...previous].filter((src) => current.has(src)));
        return next.size === previous.size ? previous : next;
      });
    }
  }, [shown, request]);
  const source = shown.before;
  const result = shown.after;
  useLayoutEffect(() => {
    const element = root.current;
    if (!(fit && element)) {
      setFrameWidth(null);
      return;
    }
    const controls = element.querySelector<HTMLElement>(
      '[data-slot="image-comparison-controls"]'
    );
    const status = element.querySelector("output");
    if (!(controls && status)) {
      return;
    }
    const measure = () => {
      const gap = Number.parseFloat(getComputedStyle(element).rowGap) || 0;
      const inner = controls.parentElement;
      const innerGap = inner
        ? Number.parseFloat(getComputedStyle(inner).rowGap) || 0
        : 0;
      const height =
        element.clientHeight -
        controls.offsetHeight -
        status.clientHeight -
        gap -
        innerGap -
        2;
      const width = Math.min(
        element.clientWidth,
        (Math.max(1, height) * result.width) / result.height
      );
      if (width > 0) {
        setFrameWidth(width);
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    for (const target of [element, controls, status]) {
      observer.observe(target);
    }
    return () => observer.disconnect();
  }, [fit, result.width, result.height]);
  const beforeReady =
    source?.status === "available" &&
    ready.has(source.src) &&
    !failed.has(source.src);
  const beforeSelectable =
    source?.status === "available" && !failed.has(source.src);
  useEffect(() => {
    const element = root.current;
    if (!element) {
      return;
    }
    const scope =
      element.closest(
        fit
          ? '[data-slot="node"], [data-slot="inline-expand-pop"], [data-slot="viewer-overlay"]'
          : '[data-slot="node"]'
      ) ?? element;
    if (scope.matches(":hover")) {
      hoveredScope.current = scope;
    }
    const enter = () => {
      hoveredScope.current = scope;
    };
    const leave = () => {
      hoveredScope.current = null;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (
        hoveredScope.current !== scope ||
        event.defaultPrevented ||
        event.altKey ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        (event.key !== "ArrowLeft" && event.key !== "ArrowRight") ||
        element.closest('[inert], [hidden], [aria-hidden="true"]') ||
        (event.target instanceof Node && element.contains(event.target)) ||
        (event.target instanceof Element &&
          event.target.closest(
            'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="slider"], [role="combobox"], [role="menu"], [role="listbox"]'
          ))
      ) {
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.key === "ArrowRight") {
        onSideChange("after");
      } else if (beforeSelectable) {
        onSideChange("before");
      }
    };
    scope.addEventListener("pointerenter", enter);
    scope.addEventListener("pointerleave", leave);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      scope.removeEventListener("pointerenter", enter);
      scope.removeEventListener("pointerleave", leave);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [beforeSelectable, fit, onSideChange]);
  const afterReady =
    result.status === "available" &&
    ready.has(result.src) &&
    !failed.has(result.src);
  const side =
    seenKey === shown.pairKey && selectedSide === "before" && beforeReady
      ? "before"
      : "after";
  const beforeMissing =
    !source ||
    source.status === "missing" ||
    (source.status === "available" && failed.has(source.src));
  const afterMissing =
    result.status === "missing" ||
    (result.status === "available" && failed.has(result.src));
  const loading =
    pending ||
    shown !== request.pair ||
    !(afterReady || afterMissing) ||
    (selectedSide === "before" && !beforeReady && !beforeMissing) ||
    source?.status === "pending";
  const label =
    side === "before" ? `Before · ${source?.name ?? ""}` : shown.afterLabel;
  const status = afterMissing
    ? "After unavailable"
    : loading
      ? `${label} · Loading comparison`
      : beforeMissing
        ? `${label} · Before unavailable`
        : label;
  // Keep decoded old images mounted until the new After has loaded. No crossfade or refit.
  const images = new Map<string, NonNullable<Pair["before"]>>();
  for (const image of [
    shown.before,
    shown.after,
    request.pair.before,
    request.pair.after,
  ]) {
    if (image?.status === "available") {
      images.set(image.src, image);
    }
  }
  const visibleSrc =
    side === "before" && source?.status === "available"
      ? source.src
      : afterReady && result.status === "available"
        ? result.src
        : undefined;
  return (
    // biome-ignore lint/a11y/noNoninteractiveElementInteractions: Contains arrow navigation from its native buttons without claiming keys from text fields.
    <fieldset
      aria-busy={loading}
      aria-label="Image comparison"
      className={cn(
        "nodrag nopan flex min-w-0 flex-col gap-3",
        fit && "h-full min-h-0 w-full",
        className
      )}
      data-slot="image-comparison"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
          return;
        }
        if (
          event.target instanceof Element &&
          event.target.closest(
            'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]'
          )
        ) {
          return;
        }
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        const fromControl =
          event.target === beforeButton.current ||
          event.target === afterButton.current;
        if (event.key === "ArrowLeft" && beforeSelectable) {
          onSideChange("before");
          if (fromControl) {
            beforeButton.current?.focus({ preventScroll: true });
          }
        }
        if (event.key === "ArrowRight") {
          onSideChange("after");
          if (fromControl) {
            afterButton.current?.focus({ preventScroll: true });
          }
        }
      }}
      ref={root}
    >
      <div
        className={cn("flex min-w-0 flex-col gap-3.5", fit && "min-h-0 flex-1")}
      >
        <div
          className="flex w-fit items-center gap-px rounded-[calc(var(--radius-field)+2px)] border border-glass-inset-border bg-glass-inset-bg p-px"
          data-slot="image-comparison-controls"
        >
          <Button
            aria-pressed={side === "before"}
            className="border-transparent font-sans aria-pressed:bg-glass-raised-bg aria-pressed:text-foreground aria-pressed:shadow-sm"
            disabled={!beforeSelectable}
            onClick={() => onSideChange("before")}
            ref={beforeButton}
            size="xs"
            type="button"
            variant="plain"
          >
            ← Before
          </Button>
          <Button
            aria-pressed={side === "after"}
            className="border-transparent font-sans aria-pressed:bg-glass-raised-bg aria-pressed:text-foreground aria-pressed:shadow-sm"
            onClick={() => onSideChange("after")}
            ref={afterButton}
            size="xs"
            type="button"
            variant="plain"
          >
            After →
          </Button>
        </div>
        <div
          className={cn(
            "relative rounded-media border border-glass-inset-border bg-glass-inset-bg",
            fit && "mx-auto w-fit max-w-full"
          )}
          data-slot="image-comparison-frame"
        >
          <svg
            aria-hidden="true"
            className={cn("block h-auto", fit ? "max-w-full" : "w-full")}
            data-slot="image-comparison-ratio"
            height={
              frameWidth
                ? (frameWidth * result.height) / result.width
                : result.height
            }
            viewBox={`0 0 ${result.width} ${result.height}`}
            width={frameWidth ?? result.width}
          />
          {[...images].map(([src, image]) => (
            // biome-ignore lint/a11y/noNoninteractiveElementInteractions: Image load/error events report decode readiness, not user interaction.
            <img
              alt={
                src === visibleSrc
                  ? side === "before"
                    ? (source?.name ?? image.name)
                    : result.name
                  : image.name
              }
              className="absolute inset-0 h-full w-full rounded-media object-contain"
              height={image.height}
              hidden={src !== visibleSrc}
              key={src}
              onError={() => setFailed((prev) => new Set([...prev, src]))}
              onLoad={() => setReady((prev) => new Set([...prev, src]))}
              src={src}
              width={image.width}
            />
          ))}
        </div>
      </div>
      <output
        aria-live="polite"
        className="min-h-5 truncate text-muted-foreground text-xs"
        title={status}
      >
        {status}
      </output>
    </fieldset>
  );
}
