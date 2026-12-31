/**
 * Whether the page runs as an app opened from the Home Screen (or an installed
 * web app), with no browser bars. iPadOS reports it through `display-mode`
 * and, in older versions, `navigator.standalone`.
 */
export function isStandaloneApp(): boolean {
  if (window.matchMedia?.("(display-mode: standalone)").matches) {
    return true;
  }
  return "standalone" in navigator && navigator.standalone === true;
}
