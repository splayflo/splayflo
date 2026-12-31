/** Keep the gesture's cursor even outside the image, then restore its owner. */
export function holdSelectionCursor(document: Document, cursor: string) {
  const root = document.documentElement;
  const previous = root.getAttribute("data-replace-cursor");
  root.setAttribute("data-replace-cursor", cursor);
  return () => {
    if (previous === null) {
      root.removeAttribute("data-replace-cursor");
    } else {
      root.setAttribute("data-replace-cursor", previous);
    }
  };
}
