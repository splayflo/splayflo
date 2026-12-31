/**
 * Saves `src` under `filename` via a synthetic anchor click. The anchor is
 * attached before clicking because Firefox ignores clicks on detached nodes.
 */
export function triggerDownload(src: string, filename: string): void {
  if (typeof document === "undefined") {
    return;
  }

  const anchor = document.createElement("a");
  anchor.href = src;
  anchor.download = filename;
  anchor.rel = "noopener";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}
