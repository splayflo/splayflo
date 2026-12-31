import * as React from "react";

/** Radix Presence retains a closing overlay until its CSS exit finishes. */
export function useInertOnClose<T extends HTMLElement>(
  ref: React.Ref<T> | undefined,
  enabled = true
) {
  const observer = React.useRef<MutationObserver | null>(null);
  return React.useCallback(
    (node: T | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (node && enabled) {
        let masked = false;
        let priorInert = false;
        let priorHidden: string | null = null;
        const update = () => {
          const closed = node.dataset.state === "closed";
          if (closed && !masked) {
            priorInert = node.inert;
            priorHidden = node.getAttribute("aria-hidden");
            masked = true;
            node.inert = true;
            if (
              document.activeElement instanceof HTMLElement &&
              node.contains(document.activeElement)
            ) {
              document.activeElement.blur();
            }
            node.setAttribute("aria-hidden", "true");
          } else if (!closed && masked) {
            node.inert = priorInert;
            if (priorHidden === null) {
              node.removeAttribute("aria-hidden");
            } else {
              node.setAttribute("aria-hidden", priorHidden);
            }
            masked = false;
          }
        };
        update();
        observer.current = new MutationObserver(update);
        observer.current.observe(node, {
          attributes: true,
          attributeFilter: ["data-state"],
        });
      }
      if (typeof ref === "function") {
        ref(node);
      } else if (ref) {
        ref.current = node;
      }
    },
    [enabled, ref]
  );
}
