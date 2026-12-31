import * as React from "react";

type Observer = { observe: (element: Element) => void; disconnect: () => void };

const observeResize = (callback: () => void): Observer =>
  new ResizeObserver(callback);

/**
 * The layout width of the box's first child, for a box whose width moves on a
 * spring. `offsetWidth`, because the canvas zoom scales every on-screen box:
 * motion resolves `width: "auto"` from `getBoundingClientRect`, so at zoom
 * 0.84 a box settled at 0.84 of its content and snapped to the rest when
 * motion let go. A spring toward this number lands where the box rests.
 * Measured after every render, since the child may have been swapped, and on
 * every resize; `null` until the child has a width.
 */
export function useContentWidth(
  boxRef: React.RefObject<HTMLElement | null>,
  createObserver: (callback: () => void) => Observer = observeResize
): number | null {
  const [width, setWidth] = React.useState<number | null>(null);
  React.useLayoutEffect(() => {
    const content = boxRef.current?.firstElementChild;
    if (!(content instanceof HTMLElement)) {
      return;
    }
    const measure = () => {
      const next = content.offsetWidth;
      if (next > 0) {
        setWidth(next);
      }
    };
    measure();
    const observer = createObserver(measure);
    observer.observe(content);
    return () => observer.disconnect();
  });
  return width;
}
