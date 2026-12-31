/** Loads a same-origin picture; rejects with the source in the message, or with the signal's reason. */
export function loadImage(
  src: string,
  signal?: AbortSignal
): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason);
      return;
    }
    const image = new Image();
    const onAbort = () => {
      image.onload = null;
      image.onerror = null;
      image.removeAttribute("src");
      reject(signal?.reason);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    image.onload = () => {
      signal?.removeEventListener("abort", onAbort);
      resolve(image);
    };
    image.onerror = () => {
      signal?.removeEventListener("abort", onAbort);
      reject(new Error(`Could not load ${src}`));
    };
    image.src = src;
  });
}
