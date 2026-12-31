/** What a reload that waits for the connection reads of the browser window. */
export type ReloadTarget = {
  navigator: { onLine: boolean };
  location: { reload: () => void };
  addEventListener(type: "online", listener: () => void): void;
  removeEventListener(type: "online", listener: () => void): void;
};

/**
 * A reload of the page that waits for the browser to be online: at once
 * while `navigator.onLine` is true, else at the window's next `online`
 * event. Offline, a reload lands on the browser's own offline page, which
 * nothing of Muse's reaches again: a tab another tab's sign-out parked while
 * offline would stay there after "Stay signed in" (sync spec §12). Until then
 * the page stays as it is ("Signing out…" in a parked tab). Several calls
 * while offline reload once. `target` is read only when it is called.
 */
export function createReloadWhenOnline(target: () => ReloadTarget): () => void {
  let waiting = false;
  return () => {
    const browser = target();
    if (browser.navigator.onLine) {
      browser.location.reload();
      return;
    }
    if (waiting) {
      return;
    }
    waiting = true;
    const onOnline = () => {
      browser.removeEventListener("online", onOnline);
      waiting = false;
      browser.location.reload();
    };
    browser.addEventListener("online", onOnline);
  };
}
