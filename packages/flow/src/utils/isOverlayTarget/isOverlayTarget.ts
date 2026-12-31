/**
 * True when the event's target sits inside a portaled overlay — a popover's
 * content, a dialog, or a node's side panel (UIKit's `DockedPanel`). The
 * canvas key and clipboard handlers ignore those events: each is its own
 * surface, and a Delete press inside one must not delete the node behind it.
 */
export function isOverlayTarget(target: EventTarget | null): boolean {
  return (
    target instanceof Element &&
    target.closest(
      '[data-slot="popover-content"], [role="dialog"], [data-slot="flow-side-panel"]'
    ) !== null
  );
}
