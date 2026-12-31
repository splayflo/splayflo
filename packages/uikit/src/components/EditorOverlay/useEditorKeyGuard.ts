import { useIsPresent } from "motion/react";
import * as React from "react";
import { isTextField } from "./isTextField";

export type EditorKeyGuardOptions = {
  rootRef: React.RefObject<HTMLElement | null>;
  /** The overlay's `data-slot` (`EditorOverlay`'s `dataSlot`): "inside the editor" means inside it. */
  slot: string;
  /** The editor's key handler; returns whether it consumed the key. */
  onKey: (event: KeyboardEvent) => boolean;
};

/**
 * Keeps keys, clipboard events and focus inside a full-screen editor (after
 * Muse's SessionOverlay). Keys inside the root go through the returned React
 * `onKeyDown` — a native listener on the root would stop them before React's
 * own listener on the portal's container and break every child's handler.
 * Keys aimed anywhere else go to `onKey` and stop, so the canvas behind never
 * sees them: a menu that portals its content out of the root is therefore
 * keyboard-dead inside a guarded editor; use inline controls there.
 * While the editor plays its exit (under `AnimatePresence`) the guard stands
 * down: the closing copy takes no keys, and they reach the canvas again.
 */
export function useEditorKeyGuard({
  rootRef,
  slot,
  onKey,
}: EditorKeyGuardOptions) {
  const present = useIsPresent();
  const onKeyRef = React.useRef(onKey);
  React.useLayoutEffect(() => {
    onKeyRef.current = onKey;
  });

  React.useEffect(() => {
    const root = rootRef.current;
    if (!(root && present)) {
      return;
    }
    const container = root.closest(`[data-slot="${slot}"]`);
    const inside = (box: Element | null, target: unknown) =>
      box !== null && target instanceof Node && box.contains(target);

    const keepKeys = (event: KeyboardEvent) => {
      if (inside(root, event.target)) {
        return;
      }
      const forEditor =
        event.target === document.body ||
        event.target === document.documentElement ||
        inside(container, event.target);
      if (forEditor) {
        const consumed = onKeyRef.current(event);
        if (event.key === "Escape" && !consumed) {
          return;
        }
      }
      event.stopImmediatePropagation();
    };

    const keepClipboard = (event: ClipboardEvent) => {
      if (inside(container, event.target) && isTextField(event.target)) {
        return;
      }
      if (event.type !== "paste") {
        const selection = window.getSelection();
        if (
          selection &&
          !selection.isCollapsed &&
          inside(container, selection.anchorNode)
        ) {
          return;
        }
      }
      event.preventDefault();
      event.stopImmediatePropagation();
    };

    const pullFocusBack = (event: Event) => {
      const next = event instanceof FocusEvent ? event.relatedTarget : null;
      if (inside(container, next)) {
        return;
      }
      root.focus();
    };

    window.addEventListener("keydown", keepKeys, true);
    window.addEventListener("copy", keepClipboard, true);
    window.addEventListener("cut", keepClipboard, true);
    window.addEventListener("paste", keepClipboard, true);
    container?.addEventListener("focusout", pullFocusBack);
    return () => {
      window.removeEventListener("keydown", keepKeys, true);
      window.removeEventListener("copy", keepClipboard, true);
      window.removeEventListener("cut", keepClipboard, true);
      window.removeEventListener("paste", keepClipboard, true);
      container?.removeEventListener("focusout", pullFocusBack);
    };
  }, [rootRef, slot, present]);

  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent) => {
      if (!present) {
        return;
      }
      const consumed = onKeyRef.current(event.nativeEvent);
      if (event.key === "Escape" && !consumed) {
        return;
      }
      event.stopPropagation();
    },
    [present]
  );

  return { onKeyDown };
}
