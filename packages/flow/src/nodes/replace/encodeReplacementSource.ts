import { sniffImageMime } from "@splayflo/models/contracts/media/sniffImageMime";

/** Full-size PNG, high-quality JPEG (0.9), or the existing exact lossless WebP worker. */
export async function encodeReplacementSource(
  canvas: HTMLCanvasElement,
  format: "png" | "jpeg" | "webp"
): Promise<Blob> {
  const mime = `image/${format}`;
  if (format !== "webp") {
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mime, format === "jpeg" ? 0.9 : undefined)
    );
    const actual =
      blob &&
      sniffImageMime(new Uint8Array(await blob.slice(0, 12).arrayBuffer()));
    if (!blob || blob.type !== mime || actual !== mime) {
      throw new Error(
        `Could not encode the marked source as ${format.toUpperCase()}. This browser may not support the required encoder.`
      );
    }
    return blob;
  }
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("The source image could not be prepared.");
  }
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  const worker = new Worker(
    new URL("./replacementEncoder.worker.ts", import.meta.url),
    {
      type: "module",
    }
  );
  try {
    const bytes = await new Promise<ArrayBuffer>((resolve, reject) => {
      worker.onmessage = (event: MessageEvent<unknown>) => {
        if (event.data instanceof ArrayBuffer) {
          resolve(event.data);
        } else {
          reject(
            new Error(
              typeof event.data === "string"
                ? event.data
                : "Could not encode the marked source."
            )
          );
        }
      };
      worker.onerror = () =>
        reject(new Error("Could not load the lossless WebP encoder."));
      worker.onmessageerror = () =>
        reject(new Error("Could not read the encoded source."));
      worker.postMessage(pixels, [pixels.data.buffer]);
    });
    if (sniffImageMime(new Uint8Array(bytes)) !== mime) {
      throw new Error("The lossless WebP encoder returned an invalid format.");
    }
    return new Blob([bytes], { type: mime });
  } finally {
    worker.terminate();
  }
}
