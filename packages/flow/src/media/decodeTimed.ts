import { DECODE_TIMEOUT_MS } from "./constants";
import type { DecodedMedia } from "./validateDecodedMedia";

export function decodeTimed(
  blob: Blob,
  kind: "audio" | "video"
): Promise<DecodedMedia> {
  return new Promise<DecodedMedia>((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const element =
      kind === "video"
        ? document.createElement("video")
        : document.createElement("audio");
    const timer = setTimeout(() => {
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
      reject(new Error("Timed out decoding media - unsupported codec"));
    }, DECODE_TIMEOUT_MS);
    const cleanup = () => {
      clearTimeout(timer);
      element.removeAttribute("src");
      element.load();
      URL.revokeObjectURL(url);
    };

    element.addEventListener("loadedmetadata", () => {
      const decoded: DecodedMedia = { durationMs: element.duration * 1000 };
      if (element instanceof HTMLVideoElement) {
        decoded.width = element.videoWidth;
        decoded.height = element.videoHeight;
      }
      cleanup();
      resolve(decoded);
    });
    element.addEventListener("error", () => {
      cleanup();
      reject(new Error("Could not decode media"));
    });
    element.preload = "metadata";
    element.src = url;
  });
}
