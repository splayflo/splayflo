import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useRef,
  useState,
} from "react";
import { updateParameterValues } from "./updateParameterValues";

type Options = {
  ref: RefObject<HTMLSpanElement | null>;
  track: RefObject<HTMLSpanElement | null>;
  values: number[];
  min: number;
  max: number;
  step: number;
  gap: number;
  disabled?: boolean;
  seekOnPress: boolean;
  inverted?: boolean;
  dir?: "ltr" | "rtl";
  allowedValues?: readonly number[];
  change: (values: number[]) => void;
  commit?: (values: number[]) => void;
};

export function useParameterGesture(options: Options) {
  const [dragging, setDragging] = useState(false);
  const current = useRef(options);
  current.current = options;
  const gesture = useRef<{
    pointer: number;
    index: number;
    start: number[];
    lastX: number;
    raw: number;
  } | null>(null);
  const reversed = () =>
    ((current.current.dir ??
      (current.current.ref.current
        ? getComputedStyle(current.current.ref.current).direction
        : "ltr")) ===
      "rtl") !==
    Boolean(current.current.inverted);
  const targetIndex = (target: EventTarget) =>
    target instanceof Element
      ? Number(target.closest("[data-index]")?.getAttribute("data-index") ?? 0)
      : 0;
  const focus = (index: number, focusVisible: boolean) => {
    const thumb = current.current.ref.current?.querySelectorAll<HTMLElement>(
      '[data-slot="slider-thumb"]'
    )[index];
    // Browsers ignore focus options when this element is already focused.
    if (thumb && thumb.matches(":focus-visible") !== focusVisible) {
      thumb.blur();
    }
    thumb?.focus({ preventScroll: true, focusVisible });
  };
  const apply = (
    index: number,
    value: number,
    snap: boolean,
    commit: boolean
  ) => {
    const config = current.current;
    const next = updateParameterValues(config.values, index, value, {
      ...config,
      snap,
    });
    if (next.values.some((number, at) => number !== config.values[at])) {
      config.change(next.values);
      if (commit) {
        config.commit?.(next.values);
      }
    }
    focus(next.index, commit);
    return next;
  };
  const finish = (cancel: boolean) => {
    const held = gesture.current;
    if (!held) {
      return;
    }
    gesture.current = null;
    setDragging(false);
    const config = current.current;
    if (cancel) {
      config.change(held.start);
      config.commit?.(held.start);
    } else if (
      held.start.some((value, index) => value !== config.values[index])
    ) {
      config.commit?.(config.values);
    }
    const root = config.ref.current;
    if (root?.hasPointerCapture(held.pointer)) {
      root.releasePointerCapture(held.pointer);
    }
  };
  return {
    dragging,
    onPointerDown(event: PointerEvent<HTMLSpanElement>) {
      const config = current.current;
      if (
        event.defaultPrevented ||
        config.disabled ||
        event.button !== 0 ||
        config.max <= config.min ||
        config.values.length === 0
      ) {
        return;
      }
      event.preventDefault();
      const bounds = config.track.current?.getBoundingClientRect();
      if (!bounds || bounds.width <= 0) {
        return;
      }
      const fraction = Math.max(
        0,
        Math.min(1, (event.clientX - bounds.left) / bounds.width)
      );
      const value =
        config.min +
        (reversed() ? 1 - fraction : fraction) * (config.max - config.min);
      const onThumb =
        !config.seekOnPress &&
        event.target instanceof Element &&
        event.target.closest('[data-slot="slider-thumb"]');
      let index = onThumb
        ? targetIndex(event.target)
        : config.values.reduce(
            (closest, candidate, at) =>
              Math.abs(candidate - value) <
              Math.abs((config.values[closest] ?? config.min) - value)
                ? at
                : closest,
            0
          );
      let raw = config.values[index] ?? config.min;
      if (!onThumb) {
        const next = apply(index, value, true, false);
        index = next.index;
        raw = next.values[index] ?? raw;
      }
      focus(index, false);
      gesture.current = {
        pointer: event.pointerId,
        index,
        start: [...config.values],
        lastX: event.clientX,
        raw,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      setDragging(true);
    },
    onPointerMove(event: PointerEvent<HTMLSpanElement>) {
      const held = gesture.current;
      const config = current.current;
      if (!held || event.pointerId !== held.pointer) {
        return;
      }
      event.preventDefault();
      const width = config.track.current?.getBoundingClientRect().width ?? 0;
      if (width <= 0) {
        return;
      }
      const gain =
        ((config.max - config.min) / width) *
        (reversed() ? -1 : 1) *
        (event.shiftKey ? 0.1 : 1);
      held.raw = Math.max(
        config.min,
        Math.min(config.max, held.raw + (event.clientX - held.lastX) * gain)
      );
      held.lastX = event.clientX;
      held.index = apply(held.index, held.raw, true, false).index;
    },
    onPointerUp() {
      finish(false);
    },
    onPointerCancel() {
      finish(true);
    },
    onLostPointerCapture() {
      finish(true);
    },
    onKeyDown(event: KeyboardEvent<HTMLSpanElement>) {
      const config = current.current;
      if (event.defaultPrevented || config.disabled) {
        return;
      }
      if (event.key === "Escape" && gesture.current) {
        event.preventDefault();
        event.stopPropagation();
        finish(true);
        return;
      }
      let index = targetIndex(event.target);
      const value = config.values[index];
      if (value === undefined) {
        return;
      }
      let next: number;
      if (event.key === "Home") {
        index = 0;
        next = config.min;
      } else if (event.key === "End") {
        index = config.values.length - 1;
        next = config.max;
      } else if (
        [
          "ArrowRight",
          "ArrowLeft",
          "ArrowUp",
          "ArrowDown",
          "PageUp",
          "PageDown",
        ].includes(event.key)
      ) {
        const increasing =
          event.key === "ArrowUp" ||
          event.key === "PageUp" ||
          event.key === (reversed() ? "ArrowLeft" : "ArrowRight");
        if (config.allowedValues?.length) {
          next = increasing
            ? (config.allowedValues.find((candidate) => candidate > value) ??
              config.max)
            : ([...config.allowedValues]
                .reverse()
                .find((candidate) => candidate < value) ?? config.min);
        } else {
          const multiplier =
            event.shiftKey || event.key.startsWith("Page") ? 10 : 1;
          next = Number(
            (
              value +
              config.step * multiplier * (increasing ? 1 : -1)
            ).toPrecision(15)
          );
        }
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
      apply(index, next, false, true);
    },
  };
}
