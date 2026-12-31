/**
 * Anonymous CORS keeps the canvas untainted, so the export can read it back.
 * Resolves on `load`, not on `decode()`: a page the browser holds hidden (a
 * background tab, a hidden pane) never resolves `decode()`, so a render
 * started there would hang. `drawImage` decodes a loaded image on demand.
 */
export function loadCompositionImage(
  url: string,
  createImage: () => HTMLImageElement = () => new Image()
): Promise<HTMLImageElement> {
  const image = createImage();
  image.crossOrigin = "anonymous";
  return new Promise((resolve, reject) => {
    image.addEventListener("load", () => resolve(image), { once: true });
    image.addEventListener(
      "error",
      () => reject(new Error(`Could not load image ${url}`)),
      { once: true }
    );
    image.src = url;
  });
}
