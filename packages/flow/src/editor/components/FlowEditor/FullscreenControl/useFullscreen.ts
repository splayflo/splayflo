import { toast } from "@splayflo/uikit";
import * as React from "react";
import { isStandaloneApp } from "./isStandaloneApp";

function subscribe(onChange: () => void): () => void {
  document.addEventListener("fullscreenchange", onChange);
  return () => document.removeEventListener("fullscreenchange", onChange);
}

function isFullscreen(): boolean {
  return Boolean(document.fullscreenElement);
}

/**
 * The whole page in the browser's full screen, which hides the browser's own
 * bars (on iPad, Chrome's toolbar and pop-ups over the canvas). `supported`
 * is false where the browser offers no full screen for a page, and in an app
 * opened from the Home Screen; `active`
 * follows the browser, so leaving with Escape or a system gesture shows too.
 */
export function useFullscreen(): {
  supported: boolean;
  active: boolean;
  toggle: () => void;
} {
  const active = React.useSyncExternalStore(
    subscribe,
    isFullscreen,
    () => false
  );
  const toggle = React.useCallback(() => {
    const change = isFullscreen()
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    change.catch((error: unknown) => {
      const reason = error instanceof Error ? error.message : String(error);
      toast.error(`Full screen is not available: ${reason}`);
    });
  }, []);
  // A Home Screen app has no browser bars to hide, and the browser's full
  // screen there would bring back iPadOS's flick-down exit, which a page
  // cannot stop and which a canvas you swipe on keeps setting off.
  const supported = document.fullscreenEnabled === true && !isStandaloneApp();
  return { supported, active, toggle };
}
