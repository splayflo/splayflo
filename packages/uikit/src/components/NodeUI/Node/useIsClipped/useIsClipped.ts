import * as React from "react";

/** True only when the element's text actually overflows its box. */
export function useIsClipped(
  ref: React.RefObject<HTMLElement | null>
): boolean {
  const [clipped, setClipped] = React.useState(false);

  React.useEffect(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const measure = () => {
      setClipped(element.scrollWidth > element.clientWidth);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);

  return clipped;
}
