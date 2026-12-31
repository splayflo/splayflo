import { NORMALIZED_IMAGE_QUALITY } from "@/assets/constants";
import { MAX_CAPTURE_PIXELS, MAX_CAPTURE_SIDE } from "./constants";

export function encodeCaptureFrame(video: HTMLVideoElement): Promise<{
  blob: Blob;
  width: number;
  height: number;
  position: number;
}> {
  const width = video.videoWidth;
  const height = video.videoHeight;
  const position = video.currentTime;
  if (
    video.seeking ||
    video.error ||
    video.readyState < video.HAVE_CURRENT_DATA ||
    width < 1 ||
    height < 1 ||
    !Number.isFinite(position)
  ) {
    throw new Error("Wait for a video frame to appear, then capture again.");
  }
  if (
    width > MAX_CAPTURE_SIDE ||
    height > MAX_CAPTURE_SIDE ||
    width * height > MAX_CAPTURE_PIXELS
  ) {
    throw new Error(`This ${width} × ${height} frame is too large to capture.`);
  }

  const canvas = video.ownerDocument.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("This browser could not allocate a canvas for the frame.");
  }
  context.drawImage(video, 0, 0, width, height);
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (
          blob?.size &&
          (blob.type === "image/webp" || blob.type === "image/png")
        ) {
          resolve({ blob, width, height, position });
          return;
        }
        reject(new Error("This browser could not encode the captured frame."));
      },
      "image/webp",
      NORMALIZED_IMAGE_QUALITY
    );
  });
}
