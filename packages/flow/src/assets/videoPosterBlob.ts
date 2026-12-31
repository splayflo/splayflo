import { computeScaledDims } from "./computeScaledDims";
import {
  NORMALIZED_IMAGE_MIME,
  NORMALIZED_IMAGE_QUALITY,
  VIDEO_POSTER_TIMEOUT_MS,
} from "./constants";

/** Grabs frame 0 of a video blob and encodes it as a webp poster. */
export function videoPosterBlob(
  blob: Blob,
  maxDimension: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const video = document.createElement("video");
    let settled = false;
    let rendering = false;

    const finish = (run: () => void) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      video.removeAttribute("src");
      run();
    };

    const timer = setTimeout(
      () => finish(() => reject(new Error("video poster timed out"))),
      VIDEO_POSTER_TIMEOUT_MS
    );

    const renderPoster = () => {
      if (rendering || settled) {
        return;
      }
      rendering = true;
      const scaled = computeScaledDims(
        video.videoWidth,
        video.videoHeight,
        maxDimension
      );
      const canvas = new OffscreenCanvas(scaled.width, scaled.height);
      const context = canvas.getContext("2d");
      if (!context) {
        finish(() => reject(new Error("no 2d context")));
        return;
      }
      context.drawImage(video, 0, 0, scaled.width, scaled.height);
      canvas
        .convertToBlob({
          type: NORMALIZED_IMAGE_MIME,
          quality: NORMALIZED_IMAGE_QUALITY,
        })
        .then((poster) => finish(() => resolve(poster)))
        .catch((error: unknown) => finish(() => reject(error)));
    };
    video.addEventListener("loadeddata", renderPoster);
    video.addEventListener("seeked", renderPoster);
    video.addEventListener("error", () =>
      finish(() => reject(new Error("video could not be decoded")))
    );
    video.addEventListener("loadedmetadata", () => {
      video.currentTime = 0;
    });

    video.preload = "auto";
    video.muted = true;
    video.src = url;
  });
}
