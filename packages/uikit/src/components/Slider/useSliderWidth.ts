import { type RefObject, useLayoutEffect, useState } from "react";

export function useSliderWidth(ref: RefObject<HTMLSpanElement | null>) {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    // The ruler's viewBox uses layout units, before the canvas zoom transform.
    setWidth(element.clientWidth);
    if (typeof ResizeObserver === "undefined") {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry) {
        setWidth(entry.contentRect.width);
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return width;
}
