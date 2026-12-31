import * as React from "react";
import { createPortal } from "react-dom";

type SessionOverlayProps = {
  /** The dialog's accessible name. */
  label: string;
  children: React.ReactNode;
};

/**
 * Puts a session screen over the canvas, which stays mounted underneath,
 * and keeps the canvas from acting on anything until the screen closes.
 * Making the canvas inert is not enough on its own: the editor's key
 * handlers listen on `document` (Backspace deletes, ⌘G groups, ⌘K opens
 * help), the editor handles `paste` on `document`, and overlays and Radix
 * dialogs are portaled into `body`, outside the canvas.
 */
export function SessionOverlay({ label, children }: SessionOverlayProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const root = rootRef.current;
    if (root === null) {
      return;
    }
    const previouslyFocused = document.activeElement;
    const madeInert: Element[] = [];
    for (const child of Array.from(document.body.children)) {
      if (child !== root && !child.hasAttribute("inert")) {
        child.setAttribute("inert", "");
        madeInert.push(child);
      }
    }
    // Only now: an open Radix menu traps focus and pulls it back while it is
    // live. Once it is inert it cannot, and focus stays on the screen rather
    // than falling to `body`. A screen without a button takes focus itself.
    const focusScreen = () => {
      (
        root.querySelector<HTMLElement>("[data-local-credential], button") ??
        root
      ).focus();
    };
    focusScreen();

    const isOutside = (target: EventTarget | null) =>
      !(target instanceof Node && root.contains(target));
    // Page handlers never hear a key aimed outside the screen. The browser's
    // own action is left alone: Tab must still move focus, and a stuck screen
    // must still reload from the keyboard.
    const stopKeyFromOutside = (event: KeyboardEvent) => {
      if (isOutside(event.target)) {
        event.stopImmediatePropagation();
      }
    };
    // Focus that drops to `body` (a click on the backdrop, a button that
    // went away) comes back to the screen.
    let closed = false;
    const pullFocusBack = () => {
      queueMicrotask(() => {
        if (!closed && document.activeElement === document.body) {
          focusScreen();
        }
      });
    };
    // Keep every paste away from the editor’s document capture handler.
    // Allow only the browser’s native paste into local credentials.
    const dropPaste = (event: ClipboardEvent) => {
      if (
        !(
          event.target instanceof HTMLInputElement &&
          root.contains(event.target) &&
          event.target.hasAttribute("data-local-credential")
        )
      ) {
        event.preventDefault();
      }
      event.stopImmediatePropagation();
    };
    // The screen's own keys never reach the editor's listeners on `document`.
    const keepKeysHere = (event: KeyboardEvent) => {
      event.stopPropagation();
    };
    window.addEventListener("keydown", stopKeyFromOutside, true);
    window.addEventListener("paste", dropPaste, true);
    root.addEventListener("keydown", keepKeysHere);
    root.addEventListener("focusout", pullFocusBack);
    return () => {
      closed = true;
      window.removeEventListener("keydown", stopKeyFromOutside, true);
      window.removeEventListener("paste", dropPaste, true);
      root.removeEventListener("keydown", keepKeysHere);
      root.removeEventListener("focusout", pullFocusBack);
      for (const element of madeInert) {
        element.removeAttribute("inert");
      }
      if (
        previouslyFocused instanceof HTMLElement &&
        previouslyFocused.isConnected
      ) {
        previouslyFocused.focus();
      }
    };
  }, []);

  // `pointer-events-auto`: an open Radix layer (a node's Select, the camera
  // preset menu) sets `pointer-events: none` on `body` itself, which the
  // screen would inherit, so its first tap would only close that menu.
  return createPortal(
    <div
      aria-label={label}
      aria-modal="true"
      className="pointer-events-auto fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-background p-4"
      data-muse-session-overlay=""
      ref={rootRef}
      role="dialog"
      tabIndex={-1}
    >
      {children}
    </div>,
    document.body
  );
}
