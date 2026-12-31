import * as React from "react";
import { textareaRows } from "./textareaRows";

/**
 * Grows a textarea with its text, one row at a time up to `max`, by setting
 * its `rows` attribute: measured again when the text changes and when the
 * textarea's width does (the panel is resizable).
 */
export function useAutoRows(
  ref: React.RefObject<HTMLTextAreaElement | null>,
  value: string,
  { min, max }: { min: number; max: number }
) {
  const measure = React.useCallback(() => {
    const element = ref.current;
    if (!element) {
      return;
    }
    const style = getComputedStyle(element);
    element.rows = min;
    element.rows = textareaRows({
      scrollHeight: element.scrollHeight,
      padding:
        Number.parseFloat(style.paddingTop) +
        Number.parseFloat(style.paddingBottom),
      lineHeight: Number.parseFloat(style.lineHeight),
      min,
      max,
    });
  }, [ref, min, max]);

  // The text changes the height, so a new value measures again.
  React.useLayoutEffect(measure, [measure, value]);

  React.useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === "undefined") {
      return;
    }
    let width = element.clientWidth;
    const observer = new ResizeObserver(() => {
      if (element.clientWidth !== width) {
        width = element.clientWidth;
        measure();
      }
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref, measure]);
}
