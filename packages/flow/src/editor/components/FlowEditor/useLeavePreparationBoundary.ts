import * as React from "react";
import type { FlowLeavePreparation } from "@/editor/createLeavePreparation";
import { useFlowLeavePreparation } from "@/editor/FlowPersistenceContext";
import { isOverlayTarget } from "@/utils/isOverlayTarget/isOverlayTarget";
import { isTypingTarget } from "@/utils/isTypingTarget/isTypingTarget";

const INPUT_EVENTS = [
  "beforeinput",
  "click",
  "contextmenu",
  "dblclick",
  "dragover",
  "drop",
  "keydown",
  "mousedown",
  "paste",
  "pointerdown",
  "touchstart",
  "wheel",
];

export function useLeavePreparationBoundary(
  onLeavePreparation:
    | ((handle: FlowLeavePreparation | null) => void)
    | undefined,
  ready: boolean,
  container: React.RefObject<HTMLDivElement | null>,
  panelHost: HTMLElement | null | undefined
) {
  const preparation = useFlowLeavePreparation();
  const onChange = React.useRef(onLeavePreparation);
  onChange.current = onLeavePreparation;
  const panel = React.useRef(panelHost);
  panel.current = panelHost;
  React.useLayoutEffect(() => {
    if (!ready || preparation === null) {
      return;
    }
    const publish = onChange.current;
    const unmount = preparation.mount();
    const blockInput = (event: Event) => {
      if (!preparation.isBlocked()) {
        return;
      }
      const target = event.target;
      const canvas =
        target instanceof Node &&
        (container.current?.contains(target) ||
          panel.current?.contains(target));
      const editor =
        target instanceof Element &&
        target.closest(
          '[data-slot="text-editor-overlay"], [data-slot="inline-expand-pop"]'
        ) !== null;
      // Keyboard navigation must still reach Cancel in the app chrome.
      if (event instanceof KeyboardEvent && event.key === "Tab") {
        if (canvas || editor) {
          event.stopImmediatePropagation();
        }
        return;
      }
      const globalShortcut =
        !(isTypingTarget(target) || isOverlayTarget(target)) &&
        (event.type === "paste" ||
          (event instanceof KeyboardEvent &&
            (event.key === "Delete" ||
              event.key === "Backspace" ||
              ((event.metaKey || event.ctrlKey) &&
                ["a", "g", "y", "z"].includes(event.key.toLowerCase())))));
      if (canvas || editor || globalShortcut) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    for (const type of INPUT_EVENTS) {
      window.addEventListener(type, blockInput, {
        capture: true,
        passive: false,
      });
    }
    publish?.(preparation.handle);
    return () => {
      unmount();
      publish?.(null);
      for (const type of INPUT_EVENTS) {
        window.removeEventListener(type, blockInput, true);
      }
    };
  }, [container, preparation, ready]);
}
