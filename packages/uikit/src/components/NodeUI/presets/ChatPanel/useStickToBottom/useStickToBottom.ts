import * as React from "react";

/** How far from the bottom still counts as reading the newest message. */
const PINNED_WITHIN_PX = 24;

/**
 * Keeps a scroller on its newest content while the reader is at the bottom,
 * and leaves it alone once the reader has scrolled up. `content` is whatever
 * changes when the scroller's content does.
 */
export function useStickToBottom<T extends HTMLElement>(content: unknown) {
  const ref = React.useRef<T>(null);
  const pinned = React.useRef(true);

  const onScroll = React.useCallback(() => {
    const element = ref.current;
    if (element) {
      pinned.current =
        element.scrollHeight - element.scrollTop - element.clientHeight <=
        PINNED_WITHIN_PX;
    }
  }, []);

  // `content` is not read here: its change is the reason to run again.
  React.useLayoutEffect(() => {
    const element = ref.current;
    if (element && pinned.current) {
      element.scrollTop = element.scrollHeight;
    }
  }, [content]);

  return { ref, onScroll };
}
