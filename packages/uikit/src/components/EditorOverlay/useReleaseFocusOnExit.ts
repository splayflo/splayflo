import * as React from "react";

/**
 * When a full-screen overlay starts its exit, drops focus out of the closing
 * copy, as unmounting it at once did. Chrome keeps focus on an element inside
 * an `inert` subtree, and React bubbles a key pressed there out of the portal
 * into the tree that renders it: on a canvas, a node whose wrapper moves the
 * selected node on an arrow key. With focus on the page, keys reach the
 * canvas's document listeners at once and no node handler.
 *
 * A passive effect on purpose: by the time it runs, `useEditorKeyGuard` has
 * removed the focus-out listener that would pull focus back into the editor.
 */
export function useReleaseFocusOnExit(
  rootRef: React.RefObject<HTMLElement | null>,
  present: boolean
) {
  React.useEffect(() => {
    if (present) {
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
      active.blur();
    }
  }, [rootRef, present]);
}
