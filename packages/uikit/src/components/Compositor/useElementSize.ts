import * as React from "react";
import type { FrameSize } from "./types";

type Observer = { observe: (element: Element) => void; disconnect: () => void };

const observeResize = (callback: () => void): Observer =>
  new ResizeObserver(callback);

/** Layout size: clientWidth/Height ignore CSS transforms (the overlay's open animation scales its panel). */
export function useElementSize(
  ref: React.RefObject<HTMLElement | null>,
  createObserver: (callback: () => void) => Observer = observeResize
): FrameSize {
  const [size, setSize] = React.useState<FrameSize>({ width: 0, height: 0 });
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setSize((previous) =>
        previous.width === width && previous.height === height
          ? previous
          : { width, height }
      );
    };
    measure();
    const observer = createObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, createObserver]);
  return size;
}
